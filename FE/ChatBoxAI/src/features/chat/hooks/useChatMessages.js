import { useState, useCallback, useRef } from 'react'
import { sendMessageToAI } from '../../../services/chatService.js'
import {
  createMessageId,
  loadChatMessages,
  saveChatMessages,
} from '../../../services/chatStorage.js'

const GREETING_MESSAGE_ID = 'greeting-default'
const GREETING_TEXT =
  'Chào bạn 👋 Mình là AI Coach của FitAI Gym. Bạn muốn bắt đầu với mục tiêu gì: giảm mỡ, tăng cơ hay tăng sức bền?'

function createInitialMessages() {
  return [
    {
      id: GREETING_MESSAGE_ID,
      from: 'ai',
      text: GREETING_TEXT,
      createdAt: new Date().toISOString(),
    },
  ]
}

/**
 * Khôi phục lịch sử từ localStorage khi khởi tạo.
 * Chỉ trả về lời chào mặc định nếu chưa có dữ liệu hoặc dữ liệu bị lỗi.
 */
function getInitialMessages() {
  const savedMessages = loadChatMessages()
  return savedMessages || createInitialMessages()
}

/**
 * Chuyển đổi messages (định dạng UI) sang history (định dạng Gemini API).
 * Gemini yêu cầu: role = 'user' | 'model', parts = [{ text }].
 * Bỏ qua lời chào mặc định, tin nhắn lỗi/loading và mọi tin nhắn model đứng trước tin nhắn user đầu tiên.
 */
function toGeminiHistory(messages) {
  const validMessages = messages.filter(
    (m) => m && !m.isError && !m.isLoading && m.id !== GREETING_MESSAGE_ID && m.text?.trim(),
  )

  const firstUserIndex = validMessages.findIndex((m) => m.from === 'user')
  if (firstUserIndex === -1) return []

  return validMessages.slice(firstUserIndex).map((m) => ({
    role: m.from === 'user' ? 'user' : 'model',
    parts: [{ text: m.text }],
  }))
}

/**
 * Quản lý trạng thái hội thoại với AI Coach.
 * Lưu lịch sử trong state và đồng bộ an toàn xuống localStorage
 * để khôi phục khi tải lại trang hoặc mở lại trình duyệt (không cần đăng nhập).
 */
export default function useChatMessages() {
  const [messages, setMessages] = useState(getInitialMessages)
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)

  // Ref giúp tránh stale closure và chặn gửi trùng request khi người dùng bấm liên tiếp
  const messagesRef = useRef(messages)
  const isSendingRef = useRef(false)

  const appendMessage = useCallback((newMessage, { persist = true } = {}) => {
    const nextMessages = [...messagesRef.current, newMessage]
    messagesRef.current = nextMessages
    setMessages(nextMessages)

    if (persist) {
      saveChatMessages(nextMessages)
    }
  }, [])

  const sendMessage = useCallback(
    async (text) => {
      const trimmed = text.trim()
      if (!trimmed || isSendingRef.current) return

      isSendingRef.current = true

      // Lấy lịch sử gửi lên Gemini trước khi thêm tin nhắn user mới
      const history = toGeminiHistory(messagesRef.current)

      // Thêm tin nhắn user vào UI ngay lập tức và lưu vào localStorage
      const userMessage = {
        id: createMessageId('user'),
        from: 'user',
        text: trimmed,
        createdAt: new Date().toISOString(),
      }
      appendMessage(userMessage, { persist: true })

      setError(null)
      setIsLoading(true)

      try {
        const response = await sendMessageToAI(trimmed, history)

        if (response.success) {
          const aiMessage = {
            id: createMessageId('ai'),
            from: 'ai',
            text: response.message,
            createdAt: new Date().toISOString(),
          }
          appendMessage(aiMessage, { persist: true })
        } else {
          throw new Error(response.message || 'Phản hồi không hợp lệ từ server.')
        }
      } catch (err) {
        const errorText =
          err.message === 'Failed to fetch'
            ? 'Không thể kết nối tới server. Vui lòng kiểm tra backend đang chạy.'
            : err.message || 'Có lỗi xảy ra, vui lòng thử lại.'

        setError(errorText)
        // Chỉ hiển thị lỗi trên UI — KHÔNG lưu vào localStorage để không làm hỏng lịch sử đã lưu
        appendMessage(
          {
            id: createMessageId('err'),
            from: 'ai',
            text: `⚠️ ${errorText}`,
            isError: true,
            createdAt: new Date().toISOString(),
          },
          { persist: false },
        )
      } finally {
        isSendingRef.current = false
        setIsLoading(false)
      }
    },
    [appendMessage],
  )

  const handleSend = useCallback(() => {
    sendMessage(input)
    setInput('')
  }, [input, sendMessage])

  return { messages, input, setInput, handleSend, sendMessage, isLoading, error }
}
