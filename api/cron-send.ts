import { VercelRequest, VercelResponse } from '@vercel/node'
import { Pool } from 'pg'
import { DateTime } from 'luxon'
import fetch from 'node-fetch'

const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN!

async function sendTelegram(chatId: number, text: string) {
  const url = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text })
  })
  if (!resp.ok) throw new Error(`Telegram send failed: ${resp.status} ${await resp.text()}`)
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.headers['authorization'] !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  const db = await pool.connect()
  try {
    const users = await db.query('select id, timezone, telegram_chat_id from users')
    let totalSent = 0

    for (const u of users.rows) {
      if (!u.telegram_chat_id) continue

      const nowLocal = DateTime.now().setZone(u.timezone)
      const ymd = nowLocal.toISODate()!
      const m = nowLocal.month
      const d = nowLocal.day

      const already = await db.query('select 1 from send_log where user_id=$1 and ymd=$2', [u.id, ymd])
      if (already.rowCount) continue

      const bdays = await db.query(
        'select name from birthdays where user_id=$1 and month=$2 and day=$3 order by name',
        [u.id, m, d]
      )

      await db.query('insert into send_log (user_id, ymd) values ($1, $2) on conflict do nothing', [u.id, ymd])

      if (!bdays.rowCount) continue

      const list = bdays.rows.map((r:any) => `• ${r.name}`).join('\n')
      const text = `🎂 Today (${nowLocal.toFormat('ccc, LLL d')}):\n${list}`
      await sendTelegram(u.telegram_chat_id, text)
      totalSent++
    }

    return res.json({ ok: true, totalSent })
  } catch (e:any) {
    return res.status(500).json({ error: e.message })
  } finally {
    db.release()
  }
}
