/**
 * Test SSE stream endpoint — hiển thị NGUYÊN VĂN dữ liệu trả về
 * và log chi tiết từng sự kiện để debug bong bóng trống.
 */
import 'dotenv/config'
import http from 'http'

const body = JSON.stringify({ message: 'chào bạn', history: [] })

const options = {
  hostname: 'localhost',
  port: 3001,
  path: '/api/chat/stream',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
  },
}

console.log('=== SSE Raw Test ===')
console.log('Gửi:', body)
console.log('---')

const startTime = Date.now()

const req = http.request(options, (res) => {
  console.log('Status:', res.statusCode)
  console.log('Content-Type:', res.headers['content-type'])
  console.log('---')

  let rawData = ''
  let chunkCount = 0

  res.on('data', (chunk) => {
    const text = chunk.toString()
    rawData += text
    chunkCount++
    console.log(`[HTTP chunk #${chunkCount} @ ${Date.now() - startTime}ms]:`)
    console.log(JSON.stringify(text)) // hiện ký tự đặc biệt
    console.log('---')
  })

  res.on('end', () => {
    console.log(`\n=== DONE: ${chunkCount} HTTP chunks, ${rawData.length} bytes, ${Date.now() - startTime}ms ===`)
    console.log('\nRaw SSE events:')

    // Parse SSE events
    const lines = rawData.split('\n')
    let eventCount = 0
    for (const line of lines) {
      if (line.startsWith('data:')) {
        eventCount++
        const json = line.slice(5).trim()
        console.log(`\n[Event #${eventCount}] Raw line: ${JSON.stringify(line)}`)
        try {
          const parsed = JSON.parse(json)
          console.log(`[Event #${eventCount}] Parsed:`, JSON.stringify(parsed))
          console.log(`[Event #${eventCount}] .type = ${parsed.type}`)
          console.log(`[Event #${eventCount}] .text = ${JSON.stringify(parsed.text)}`)
          console.log(`[Event #${eventCount}] .text typeof = ${typeof parsed.text}`)
          console.log(`[Event #${eventCount}] .text truthy = ${!!parsed.text}`)
        } catch (e) {
          console.log(`[Event #${eventCount}] JSON parse error: ${e.message}`)
        }
      }
    }
    console.log(`\nTổng sự kiện SSE: ${eventCount}`)
  })
})

req.on('error', (e) => console.error('Request error:', e.message))
req.setTimeout(40000, () => { console.error('TIMEOUT 40s'); req.destroy() })

req.write(body)
req.end()
