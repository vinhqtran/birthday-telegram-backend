import { VercelRequest, VercelResponse } from '@vercel/node'
import { Pool } from 'pg'
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const secret = req.headers['x-telegram-bot-api-secret-token']
  if (!secret || secret !== process.env.TELEGRAM_WEBHOOK_SECRET) {
    return res.status(401).end()
  }

  const update = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
  const msg = update?.message
  if (!msg?.text) return res.status(200).end()

  const chatId: number = msg.chat.id
  const text: string = msg.text.trim()

  const match = text.match(/^\/link\s+([A-Za-z0-9_-]+)$/)
  if (!match) return res.status(200).end()

  const deviceToken = match[1]
  const db = await pool.connect()
  try {
    await db.query('update users set telegram_chat_id=$1 where device_token=$2', [chatId, deviceToken])
    return res.status(200).end()
  } finally {
    db.release()
  }
}
