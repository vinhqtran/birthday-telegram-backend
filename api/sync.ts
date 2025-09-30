import { VercelRequest, VercelResponse } from '@vercel/node'
import { Pool } from 'pg'
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

type Contact = { name: string; month: number; day: number }
type Payload = {
  deviceToken: string
  timezone: string
  contacts: Contact[]
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' })
  const { deviceToken, timezone, contacts } = req.body as Payload
  if (!deviceToken || !timezone || !Array.isArray(contacts)) {
    return res.status(400).json({ error: 'Missing fields' })
  }

  const db = await pool.connect()
  try {
    await db.query('BEGIN')

    const u = await db.query(
      `insert into users (device_token, timezone)
       values ($1, $2)
       on conflict (device_token) do update set timezone = excluded.timezone
       returning id`,
      [deviceToken, timezone]
    )
    const userId = u.rows[0].id

    await db.query('delete from birthdays where user_id = $1', [userId])

    if (contacts.length) {
      const values: any[] = []
      const tuples: string[] = []
      contacts.forEach((c) => {
        values.push(userId, c.name, c.month, c.day)
        tuples.push(`($${values.length - 3}, $${values.length - 2}, $${values.length - 1}, $${values.length})`)
      })
      await db.query(
        `insert into birthdays (user_id, name, month, day) values ${tuples.join(',')}`,
        values
      )
    }

    await db.query('COMMIT')
    return res.json({ ok: true, count: contacts.length })
  } catch (e:any) {
    await db.query('ROLLBACK')
    return res.status(500).json({ error: e.message })
  } finally {
    db.release()
  }
}
