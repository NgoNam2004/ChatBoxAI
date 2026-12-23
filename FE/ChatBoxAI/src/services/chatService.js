/**
 * Giao tiếp với backend AI Coach của FitAI Gym.
 * Tất cả cuộc gọi Gemini đều được thực hiện phía backend — không bao giờ gọi
 * Gemini API trực tiếp từ đây.
 */
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '')

/**
 * Tạo thông báo lỗi thân thiện theo HTTP status khi server không trả JSON hợp lệ.
 */
function getHttpErrorMessage(status) {
  if (status === 404) {
    return 'Không tìm thấy endpoint AI Coach (404). Vui lòng kiểm tra cấu hình VITE_API_BASE_URL và backend.'
  }
  if (status >= 500) {
    return `Máy chủ gặp lỗi (${status}). Vui lòng thử lại sau.`
  }
  return `Yêu cầu AI Coach thất bại (HTTP ${status}).`
}

/**
 * Gửi tin nhắn tới AI Coach và nhận phản hồi.
 *
 * @param {string} message - Tin nhắn của người dùng
 * @param {Array<{role: 'user'|'model', parts: [{text: string}]}>} history - Lịch sử hội thoại (Gemini format)
 * @returns {Promise<{success: boolean, message: string}>}
 */
export async function sendMessageToAI(message, history = []) {
  if (!API_BASE_URL) {
    throw new Error(
      'Chưa cấu hình VITE_API_BASE_URL trong file FE/ChatBoxAI/.env. Vui lòng kiểm tra cấu hình kết nối backend.',
    )
  }

  let res
  try {
    res = await fetch(`${API_BASE_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, history }),
    })
  } catch (err) {
    throw new Error('Không thể kết nối tới server. Vui lòng kiểm tra backend đang chạy.')
  }

  const rawText = await res.text()
  let data = null

  if (rawText.trim()) {
    try {
      data = JSON.parse(rawText)
    } catch {
      data = null
    }
  }

  if (!res.ok) {
    throw new Error(data?.message || getHttpErrorMessage(res.status))
  }

  if (!data || typeof data !== 'object') {
    throw new Error('Phản hồi từ server rỗng hoặc không đúng định dạng JSON.')
  }

  return data
}
