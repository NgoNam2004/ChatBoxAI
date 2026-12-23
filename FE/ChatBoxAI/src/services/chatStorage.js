/**
 * Quản lý lưu trữ lịch sử hội thoại AI Coach trên localStorage.
 * Tách biệt hoàn toàn khỏi UI component để dễ bảo trì và mở rộng
 * cho nhiều cuộc hội thoại trong tương lai.
 *
 * Lưu ý bảo mật: chỉ lưu allowlist các trường nội dung chat cơ bản
 * (id, from, text, createdAt) — tuyệt đối không lưu API key, token đăng nhập,
 * hay dữ liệu nhạy cảm.
 */

export const CHAT_HISTORY_STORAGE_KEY = 'fitai_chat_history'
export const DEFAULT_CONVERSATION_ID = 'default'
const STORAGE_VERSION = 1

function isStorageAvailable() {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
  } catch {
    return false
  }
}

export function createMessageId(prefix = 'msg') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

/**
 * Chuẩn hóa một tin nhắn về đúng schema được phép lưu.
 * Loại bỏ các trường trạng thái tạm thời (isLoading, isError) và mọi trường lạ.
 */
function sanitizeMessage(msg) {
  if (!msg || typeof msg !== 'object') return null
  if (msg.isLoading || msg.isError) return null

  const from = msg.from === 'user' || msg.from === 'ai' ? msg.from : null
  const text = typeof msg.text === 'string' ? msg.text.trim() : ''
  if (!from || !text) return null

  const id =
    typeof msg.id === 'string' && msg.id.trim() ? msg.id.trim() : createMessageId(from)
  const createdAt =
    typeof msg.createdAt === 'string' && !Number.isNaN(Date.parse(msg.createdAt))
      ? msg.createdAt
      : new Date().toISOString()

  return { id, from, text, createdAt }
}

/**
 * Làm sạch danh sách tin nhắn và loại bỏ trùng lặp theo id.
 */
export function sanitizeMessages(messages) {
  if (!Array.isArray(messages)) return []

  const seenIds = new Set()
  const cleaned = []

  for (const raw of messages) {
    const msg = sanitizeMessage(raw)
    if (!msg || seenIds.has(msg.id)) continue
    seenIds.add(msg.id)
    cleaned.push(msg)
  }

  return cleaned
}

function readRawStore() {
  if (!isStorageAvailable()) return null

  try {
    const raw = window.localStorage.getItem(CHAT_HISTORY_STORAGE_KEY)
    if (!raw) return null

    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    if (parsed.version !== STORAGE_VERSION) return null
    if (!Array.isArray(parsed.conversations)) return null

    return parsed
  } catch {
    // Dữ liệu JSON lỗi hoặc localStorage bị chặn — không làm sập ứng dụng
    return null
  }
}

function writeRawStore(store) {
  if (!isStorageAvailable()) return false

  try {
    window.localStorage.setItem(CHAT_HISTORY_STORAGE_KEY, JSON.stringify(store))
    return true
  } catch {
    // Bỏ qua lỗi ghi (vd: chế độ ẩn danh, hết dung lượng quota)
    return false
  }
}

/**
 * Đọc danh sách tin nhắn của một cuộc hội thoại từ localStorage.
 * Trả về null nếu chưa có dữ liệu hoặc dữ liệu không hợp lệ/bị lỗi.
 *
 * @param {string} [conversationId]
 * @returns {Array<{id: string, from: 'user'|'ai', text: string, createdAt: string}> | null}
 */
export function loadChatMessages(conversationId = DEFAULT_CONVERSATION_ID) {
  const store = readRawStore()
  if (!store) return null

  const targetId = conversationId || store.activeConversationId || DEFAULT_CONVERSATION_ID
  const conversation = store.conversations.find((c) => c && c.id === targetId)
  if (!conversation || !Array.isArray(conversation.messages)) return null

  const messages = sanitizeMessages(conversation.messages)
  return messages.length > 0 ? messages : null
}

/**
 * Lưu danh sách tin nhắn của một cuộc hội thoại vào localStorage.
 * Giữ nguyên các cuộc hội thoại khác trong cùng cấu trúc để sẵn sàng mở rộng.
 *
 * @param {Array} messages
 * @param {string} [conversationId]
 * @returns {boolean} true nếu lưu thành công
 */
export function saveChatMessages(messages, conversationId = DEFAULT_CONVERSATION_ID) {
  const cleanedMessages = sanitizeMessages(messages)
  if (cleanedMessages.length === 0) return false

  const now = new Date().toISOString()
  const existingStore = readRawStore()
  const conversations = existingStore
    ? existingStore.conversations.filter((c) => c && typeof c.id === 'string')
    : []

  const index = conversations.findIndex((c) => c.id === conversationId)
  const existingConversation = index >= 0 ? conversations[index] : null

  const updatedConversation = {
    id: conversationId,
    title: existingConversation?.title || 'AI Coach',
    createdAt: existingConversation?.createdAt || cleanedMessages[0].createdAt || now,
    updatedAt: now,
    messages: cleanedMessages,
  }

  if (index >= 0) {
    conversations[index] = updatedConversation
  } else {
    conversations.push(updatedConversation)
  }

  return writeRawStore({
    version: STORAGE_VERSION,
    activeConversationId: conversationId,
    conversations,
  })
}

/**
 * Xóa lịch sử hội thoại khỏi localStorage (tiện ích dùng cho reset / mở rộng sau này).
 */
export function clearChatHistory(conversationId = null) {
  if (!isStorageAvailable()) return

  try {
    if (!conversationId) {
      window.localStorage.removeItem(CHAT_HISTORY_STORAGE_KEY)
      return
    }

    const store = readRawStore()
    if (!store) return

    const remaining = store.conversations.filter((c) => c && c.id !== conversationId)
    if (remaining.length === 0) {
      window.localStorage.removeItem(CHAT_HISTORY_STORAGE_KEY)
      return
    }

    writeRawStore({
      version: STORAGE_VERSION,
      activeConversationId:
        store.activeConversationId === conversationId ? remaining[0].id : store.activeConversationId,
      conversations: remaining,
    })
  } catch {
    // ignore storage errors
  }
}
