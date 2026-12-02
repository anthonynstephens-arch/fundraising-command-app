import nodemailer from 'nodemailer'
import type {createAdminClient} from '@/lib/supabase/admin'
export function emailConfigured(){return !!(process.env.SMTP_HOST&&process.env.SMTP_USER&&process.env.SMTP_PASSWORD)}
export function emailTransport(){
 if(!emailConfigured())throw Error('Email delivery is not configured.')
 const port=Number(process.env.SMTP_PORT||465)
 return nodemailer.createTransport({host:process.env.SMTP_HOST,port,secure:process.env.SMTP_SECURE==='true'||port===465,requireTLS:port!==465,auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASSWORD},connectionTimeout:7000,greetingTimeout:7000,socketTimeout:10000})
}
export function emailSender(){return {bcc:'anthony@detroitdecalandapparel.com',from:{name:process.env.NOTIFICATION_FROM_NAME||'Fundraiser Command',address:process.env.NOTIFICATION_FROM_EMAIL||process.env.SMTP_USER!},replyTo:process.env.NOTIFICATION_REPLY_TO}}

export async function sendTrackedEmail(
  db: ReturnType<typeof createAdminClient>,
  category: string,
  message: Parameters<ReturnType<typeof emailTransport>['sendMail']>[0] & {to: string; subject: string},
) {
  const created_at = new Date().toISOString()
  const entry = {source: 'direct', category, recipient: message.to, subject: message.subject, created_at}
  async function record(status: 'sent' | 'failed') {
    try {
      const {error} = await db.from('email_delivery_archive').insert({
        ...entry, status,
        sent_at: status === 'sent' ? new Date().toISOString() : null,
        last_error: status === 'failed' ? 'Email server did not accept the message.' : null,
      })
      if (error) console.error('Could not record email delivery history')
    } catch {
      console.error('Could not record email delivery history')
    }
  }
  let transport: ReturnType<typeof emailTransport> | undefined
  try {
    transport = emailTransport()
    const result = await transport.sendMail(message)
    if (!result.accepted.some((address: string) => address.toLowerCase() === message.to.toLowerCase())) throw Error('Email server did not accept the message.')
  } catch (error) {
    await record('failed')
    throw error
  } finally {
    transport?.close()
  }
  await record('sent')
}
