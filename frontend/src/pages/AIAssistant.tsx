import { useEffect, useState } from 'react'
import { Bot, Send, FileText, Sparkles, Lightbulb, Loader2, CheckCircle2, XCircle, RotateCcw, MessageSquare, Plus, Trash2 } from 'lucide-react'
import { api } from '../services/api'
import { getFriendlyApiError } from '../services/errors'

type QuizQuestion = {
  question: string
  options: string[]
  correct: number
  explanation?: string
}

type Flashcard = { front: string; back: string }

const suggestions = [
  'Explain Dijkstra’s algorithm step-by-step',
  'What is database normalization (1NF to BCNF)?',
  'How does the virtual DOM work in React?',
  'Explain backpropagation in deep learning',
  'What are ACID properties in DBMS?',
]

export default function AIAssistant() {
  const [tab, setTab] = useState<'chat' | 'summarize' | 'quiz' | 'flashcards'>('chat')

  // Chat State
  const [message, setMessage] = useState('')
  const [mode, setMode] = useState('default')
  const [chat, setChat] = useState<{ role: 'ai' | 'user'; content: string }[]>([
    {
      role: 'ai',
      content: "Hello! I'm your StudentOS Chatbot. Ask a question, get a concept explained, or create quizzes and flashcards for your studies.",
    },
  ])
  const [chatLoading, setChatLoading] = useState(false)
  const [conversationId, setConversationId] = useState<number | null>(null)
  const [conversations, setConversations] = useState<any[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null)
  const [aiStatusError, setAiStatusError] = useState('')
  const [aiSetupMessage, setAiSetupMessage] = useState('')


  const loadConversations = async () => {
    setHistoryLoading(true)
    try {
      const response = await api.get('/ai/conversations')
      setConversations(Array.isArray(response.data) ? response.data : [])
    } catch (err) {
      console.error('Could not load saved chatbot conversations', err)
    } finally {
      setHistoryLoading(false)
    }
  }

  const startNewConversation = async () => {
    try {
      const response = await api.post('/ai/conversations', { title: 'New conversation' })
      setConversationId(response.data.id)
      setMode(response.data.mode || 'default')
      setChat([{
        role: 'ai',
        content: "Hello! I'm your StudentOS Chatbot. Ask a question, get a concept explained, or create quizzes and flashcards for your studies.",
      }])
      setMessage('')
      await loadConversations()
    } catch (err) {
      setAiStatusError(getFriendlyApiError(err, 'Could not start a new conversation.'))
    }
  }

  const openConversation = async (id: number) => {
    setHistoryLoading(true)
    try {
      const response = await api.get('/ai/conversations/' + id)
      const saved = response.data
      setConversationId(saved.id)
      setMode(saved.mode || 'default')
      setChat((saved.messages || []).map((item: any) => ({
        role: item.role === 'assistant' ? 'ai' as const : 'user' as const,
        content: item.content,
      })))
      if (!saved.messages?.length) {
        setChat([{ role: 'ai', content: 'This is a new conversation. Ask a question to get started.' }])
      }
      setMessage('')
    } catch (err) {
      setAiStatusError(getFriendlyApiError(err, 'Could not reopen this conversation.'))
    } finally {
      setHistoryLoading(false)
    }
  }

  const deleteConversation = async (id: number) => {
    try {
      await api.delete('/ai/conversations/' + id)
      if (conversationId === id) {
        setConversationId(null)
        setChat([{
          role: 'ai',
          content: "Hello! I'm your StudentOS Chatbot. Ask a question, get a concept explained, or create quizzes and flashcards for your studies.",
        }])
      }
      await loadConversations()
    } catch (err) {
      setAiStatusError(getFriendlyApiError(err, 'Could not delete this conversation.'))
    }
  }

  useEffect(() => {
    void loadConversations()
  }, [])

  useEffect(() => {
    let active = true
    api.get('/ai/status')
      .then(({ data }) => {
        if (active) {
          setAiAvailable(Boolean(data.available))
          setAiSetupMessage(data.message || '')
        }
      })
      .catch((err) => {
        if (active) setAiStatusError(getFriendlyApiError(err, 'Could not check AI availability.'))
      })
    return () => { active = false }
  }, [])

  // Summarize State
  const [summaryInput, setSummaryInput] = useState('')
  const [summaryOutput, setSummaryOutput] = useState('')
  const [summarizeLoading, setSummarizeLoading] = useState(false)

  // Quiz State
  const [quizTopic, setQuizTopic] = useState('Data Structures')
  const [quizDifficulty, setQuizDifficulty] = useState('medium')
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([])
  const [quizError, setQuizError] = useState('')
  const [quizSelectedAnswers, setQuizSelectedAnswers] = useState<Record<number, number>>({})
  const [quizLoading, setQuizLoading] = useState(false)
  const [quizSubmitted, setQuizSubmitted] = useState(false)

  // Flashcards State
  const [flashcardTopic, setFlashcardTopic] = useState('Operating Systems')
  const [flashcards, setFlashcards] = useState<Flashcard[]>([])
  const [flashcardError, setFlashcardError] = useState('')
  const [revealedCards, setRevealedCards] = useState<Record<number, boolean>>({})
  const [flashcardLoading, setFlashcardLoading] = useState(false)

  // Chat Handler
  const handleSend = async (userMsg?: string) => {
    const textToSend = (userMsg ?? message).trim()
    if (!textToSend || chatLoading) return

    const history = chat
      .slice(1)
      .slice(-10)
      .map((entry) => ({
        role: entry.role === 'ai' ? 'assistant' as const : 'user' as const,
        content: entry.content,
      }))

    setChat((previous) => [...previous, { role: 'user', content: textToSend }])
    if (userMsg === undefined) setMessage('')
    setChatLoading(true)

    try {
      const res = await api.post(
        '/ai/chat',
        { message: textToSend, mode, history, conversation_id: conversationId },
        { timeout: 60000 },
      )
      if (typeof res.data.response !== 'string' || !res.data.response.trim()) {
        throw new Error('The AI returned an empty response.')
      }
      setChat((previous) => [...previous, { role: 'ai', content: res.data.response }])
      if (res.data.conversation_id) setConversationId(res.data.conversation_id)
      void loadConversations()
    } catch (err) {
      setChat((previous) => [
        ...previous,
        { role: 'ai', content: getFriendlyApiError(err, 'The AI tutor could not answer this request. Please retry.') },
      ])
    } finally {
      setChatLoading(false)
    }
  }

  // Summarize Handler
  const handleSummarize = async () => {
    if (!summaryInput.trim()) return
    setSummarizeLoading(true)
    setSummaryOutput('')
    try {
      const res = await api.post('/ai/summarize', { content: summaryInput, max_length: 400 }, { timeout: 60000 })
      setSummaryOutput(res.data.summary)
    } catch (err) {
      setSummaryOutput(getFriendlyApiError(err, 'The AI could not summarize this content. Please retry.'))
    } finally {
      setSummarizeLoading(false)
    }
  }

  // Quiz Generator Handler
  const handleGenerateQuiz = async () => {
    if (!quizTopic.trim()) return
    setQuizLoading(true)
    setQuizError('')
    setQuizQuestions([])
    setQuizSubmitted(false)
    setQuizSelectedAnswers({})
    try {
      const res = await api.post('/ai/generate-quiz', {
        topic: quizTopic.trim(),
        count: 5,
        difficulty: quizDifficulty,
      }, { timeout: 60000 })
      setQuizQuestions(Array.isArray(res.data.questions) ? res.data.questions : [])
    } catch (err) {
      setQuizError(getFriendlyApiError(err, 'The AI could not generate this quiz. Please retry.'))
    } finally {
      setQuizLoading(false)
    }
  }

  // Flashcards Handler
  const handleGenerateFlashcards = async () => {
    if (!flashcardTopic.trim()) return
    setFlashcardLoading(true)
    setFlashcardError('')
    setFlashcards([])
    setRevealedCards({})
    try {
      const res = await api.post('/ai/generate-flashcards', {
        topic: flashcardTopic.trim(),
        count: 6,
      }, { timeout: 60000 })
      setFlashcards(Array.isArray(res.data.cards) ? res.data.cards : [])
    } catch (err) {
      setFlashcardError(getFriendlyApiError(err, 'The AI could not generate flashcards. Please retry.'))
    } finally {
      setFlashcardLoading(false)
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto ai-chat-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Bot className="text-primary" /> Chatbot
          </h1>
          <p className="text-dark-muted">Instant concept tutoring, smart summaries, adaptive quizzes & flashcards</p>
          <div className="mt-2 flex items-center gap-2 text-xs">
            <span className={`inline-block h-2 w-2 rounded-full ${aiAvailable === true ? 'bg-emerald-400' : aiAvailable === false ? 'bg-amber-400' : 'bg-slate-400'}`} />
            <span className="text-dark-muted">
              {aiAvailable === true ? 'Gemini model available' : aiAvailable === false ? 'AI unavailable' : 'Checking AI connection…'}
            </span>
          </div>
          {aiAvailable === false && aiSetupMessage && (
            <p className="mt-1 text-xs text-amber-300">{aiSetupMessage}</p>
          )}
          {aiStatusError && <p className="mt-1 text-xs text-rose-300">{aiStatusError}</p>}
        </div>
        <div className="ai-tool-tabs flex gap-1 glass rounded-xl p-1">
          {(['chat', 'summarize', 'quiz', 'flashcards'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all capitalize ${
                tab === t ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'text-dark-muted hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Tab: Chat */}
      {tab === 'chat' && (
        <div className="ai-chat-layout grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="ai-chat-panel lg:col-span-2 glass rounded-2xl flex flex-col h-[650px] border border-dark-border">
            {/* Conversation controls */}
            <div className="flex items-center justify-between gap-3 border-b border-dark-border px-5 py-2.5">
              <div className="flex min-w-0 items-center gap-2 text-xs text-dark-muted">
                <MessageSquare size={14} className="shrink-0 text-primary"/>
                <span className="truncate">{conversations.find((item) => item.id === conversationId)?.title || 'New conversation'}</span>
              </div>
              <button type="button" onClick={() => void startNewConversation()} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white">
                <Plus size={13}/>New chat
              </button>
            </div>

            {/* Mode Selector */}
            <div className="ai-chat-mode px-6 py-3 border-b border-dark-border flex items-center justify-between text-xs">
              <span className="text-dark-muted">Tutoring Mode:</span>
              <div className="ai-chat-mode-options flex gap-1.5">
                {[
                  { id: 'default', label: 'General' },
                  { id: 'exam', label: 'Exam Prep' },
                  { id: 'interview', label: 'Technical Interview' },
                  { id: 'beginner', label: 'Simple' },
                ].map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setMode(m.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                      mode === m.id ? 'bg-primary/20 text-primary border border-primary/30' : 'text-dark-muted hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Chat Body */}
            <div className="ai-chat-messages flex-1 overflow-y-auto p-6 space-y-4">
              {chat.map((c, i) => (
                <div key={i} className={`flex gap-3 ${c.role === 'user' ? 'justify-end' : ''}`}>
                  {c.role === 'ai' && (
                    <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0">
                      <Bot size={16} className="text-primary" />
                    </div>
                  )}
                  <div
                    className={`max-w-[82%] p-4 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                      c.role === 'user'
                        ? 'bg-primary text-white shadow-md'
                        : 'bg-dark-lighter border border-dark-border text-slate-100'
                    }`}
                  >
                    {c.content}
                  </div>
                </div>
              ))}
              {chatLoading && (
                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center">
                    <Bot size={16} className="text-primary" />
                  </div>
                  <div className="bg-dark-lighter border border-dark-border p-4 rounded-2xl flex items-center gap-2">
                    <Loader2 size={16} className="animate-spin text-primary" />
                    <span className="text-xs text-dark-muted">Thinking & formulating answer...</span>
                  </div>
                </div>
              )}
            </div>

            {/* Chat Input */}
            <div className="ai-chat-composer p-4 border-t border-dark-border">
              <div className="flex gap-2">
                <input
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
                  className="flex-1 bg-dark-lighter border border-dark-border rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-primary"
                  placeholder="Ask a technical concept, formula, algorithm or code doubt..."
                />
                <button
                  onClick={() => handleSend()}
                  disabled={chatLoading || !message.trim()}
                  className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center hover:bg-primary/90 transition-colors disabled:opacity-50"
                >
                  <Send size={18} />
                </button>
              </div>
            </div>
          </div>

          {/* Right Sidebar: Suggestions & Actions */}
          <div className="space-y-6 ai-chat-aside ai-tool-panel">
            <div className="glass rounded-2xl p-5 border border-dark-border">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="font-semibold text-sm">Conversation history</h3>
                <span className="text-[10px] text-dark-muted">{conversations.length} saved</span>
              </div>
              {historyLoading ? <p className="text-xs text-dark-muted">Loading saved chats…</p> : conversations.length === 0 ? (
                <p className="text-xs text-dark-muted">Your conversations will be saved here automatically.</p>
              ) : (
                <div className="max-h-64 space-y-1.5 overflow-y-auto">
                  {conversations.map((item) => (
                    <div key={item.id} className={"flex items-center gap-1 rounded-lg border px-2 py-1.5 " + (conversationId === item.id ? "border-primary/40 bg-primary/10" : "border-dark-border")}>
                      <button type="button" onClick={() => void openConversation(item.id)} className="min-w-0 flex-1 text-left">
                        <span className="block truncate text-xs font-medium">{item.title}</span>
                        <span className="mt-0.5 block text-[10px] text-dark-muted">{item.message_count} messages · {new Date(item.updated_at).toLocaleDateString()}</span>
                      </button>
                      <button type="button" aria-label="Delete conversation" title="Delete conversation" onClick={() => void deleteConversation(item.id)} className="rounded-md p-1.5 text-dark-muted hover:bg-rose-500/10 hover:text-rose-300"><Trash2 size={13}/></button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="glass rounded-2xl p-6 border border-dark-border">
              <h3 className="font-semibold text-sm mb-3">Popular Doubt Prompts</h3>
              <div className="space-y-2">
                {suggestions.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => handleSend(s)}
                    className="w-full text-left p-3 rounded-xl bg-dark-lighter border border-dark-border hover:border-primary/50 transition-all text-xs text-dark-muted hover:text-white"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="glass rounded-2xl p-6 border border-dark-border">
              <h3 className="font-semibold text-sm mb-3">Quick AI Generators</h3>
              <div className="space-y-2.5 ai-generator-list">
                <button
                  onClick={() => setTab('quiz')}
                  className="w-full flex items-center gap-3 p-3 rounded-xl bg-dark-lighter border border-dark-border hover:border-primary/50 transition-all text-left"
                >
                  <Sparkles size={16} className="text-secondary shrink-0" />
                  <div>
                    <p className="text-xs font-semibold">Generate Practice Quiz</p>
                    <p className="text-[11px] text-dark-muted">Adaptive MCQs on any subject</p>
                  </div>
                </button>
                <button
                  onClick={() => setTab('flashcards')}
                  className="w-full flex items-center gap-3 p-3 rounded-xl bg-dark-lighter border border-dark-border hover:border-primary/50 transition-all text-left"
                >
                  <Lightbulb size={16} className="text-amber-400 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold">Create Revision Flashcards</p>
                    <p className="text-[11px] text-dark-muted">Spaced repetition key terms</p>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Summarize */}
      {tab === 'summarize' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 ai-summary-layout">
          <div className="glass rounded-2xl p-6 border border-dark-border flex flex-col justify-between h-[520px]">
            <div>
              <h3 className="font-semibold text-base mb-2">Input Academic Text</h3>
              <p className="text-xs text-dark-muted mb-4">Paste notes, lecture transcripts, textbook paragraphs or paper abstracts</p>
              <textarea
                value={summaryInput}
                onChange={(e) => setSummaryInput(e.target.value)}
                maxLength={30000}
                placeholder="Paste your study content here (up to 30,000 characters)..."
                className="w-full h-80 bg-dark-lighter border border-dark-border rounded-xl p-4 text-sm text-white focus:outline-none focus:border-primary resize-none"
              />
            </div>
            <button
              onClick={handleSummarize}
              disabled={summarizeLoading || !summaryInput.trim()}
              className="bg-primary hover:bg-primary/90 text-white font-medium py-3 rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-50 mt-4"
            >
              {summarizeLoading ? <Loader2 size={18} className="animate-spin" /> : <FileText size={18} />}
              Generate Structured Summary
            </button>
          </div>

          <div className="glass rounded-2xl p-6 border border-dark-border flex flex-col justify-between h-[520px]">
            <div>
              <h3 className="font-semibold text-base mb-2">AI-Generated Summary</h3>
              <p className="text-xs text-dark-muted mb-4">Bullet points and key exam takeaways</p>
              <div className="ai-summary-output w-full h-96 bg-dark-lighter/50 border border-dark-border rounded-xl p-5 text-sm overflow-y-auto whitespace-pre-wrap leading-relaxed">
                {summaryOutput || <span className="text-dark-muted italic">Generated summary will appear here...</span>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Quiz */}
      {tab === 'quiz' && (
        <div className="space-y-6">
          {/* Controls */}
          <div className="glass rounded-2xl p-6 border border-dark-border">
            <h3 className="font-semibold text-base mb-4">Generate Custom Quiz</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs text-dark-muted block mb-1">Subject / Topic</label>
                <input
                  value={quizTopic}
                  onChange={(e) => setQuizTopic(e.target.value)}
                  placeholder="e.g. Database Normalization"
                  className="w-full bg-dark-lighter border border-dark-border rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs text-dark-muted block mb-1">Difficulty</label>
                <select
                  value={quizDifficulty}
                  onChange={(e) => setQuizDifficulty(e.target.value)}
                  className="w-full bg-dark-lighter border border-dark-border rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard / Gate Level</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  onClick={handleGenerateQuiz}
                  disabled={quizLoading}
                  className="w-full bg-primary hover:bg-primary/90 text-white font-medium py-2.5 rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                >
                  {quizLoading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                  Generate 5 Questions
                </button>
              </div>
            </div>
          </div>

          {quizError && (
            <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{quizError}</p>
          )}
          {!quizLoading && !quizError && quizQuestions.length === 0 && (
            <div className="glass rounded-2xl border border-dark-border p-10 text-center text-sm text-dark-muted">
              Choose a topic and generate a quiz. Your questions will appear here.
            </div>
          )}

          {/* Questions display */}
          {quizQuestions.length > 0 && (
            <div className="space-y-4">
              {quizQuestions.map((q, qIndex) => {
                const isSelected = quizSelectedAnswers[qIndex] !== undefined
                return (
                  <div key={qIndex} className="glass rounded-2xl p-6 border border-dark-border">
                    <p className="font-semibold text-sm mb-3">
                      {qIndex + 1}. {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {q.options?.map((opt: string, optIndex: number) => {
                        const selected = quizSelectedAnswers[qIndex] === optIndex
                        let btnStyle = 'bg-dark-lighter border-dark-border hover:border-primary/40'
                        if (quizSubmitted) {
                          if (optIndex === q.correct) btnStyle = 'bg-emerald-500/20 border-emerald-500 text-emerald-400 font-semibold'
                          else if (selected && optIndex !== q.correct) btnStyle = 'bg-rose-500/20 border-rose-500 text-rose-400'
                        } else if (selected) {
                          btnStyle = 'bg-primary/20 border-primary text-primary font-semibold'
                        }

                        return (
                          <button
                            key={optIndex}
                            disabled={quizSubmitted}
                            onClick={() => setQuizSelectedAnswers({ ...quizSelectedAnswers, [qIndex]: optIndex })}
                            className={`p-3 rounded-xl border text-left text-xs transition-all flex items-center justify-between ${btnStyle}`}
                          >
                            <span>{opt}</span>
                            {quizSubmitted && optIndex === q.correct && <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />}
                            {quizSubmitted && selected && optIndex !== q.correct && <XCircle size={16} className="text-rose-400 shrink-0" />}
                          </button>
                        )
                      })}
                    </div>
                    {quizSubmitted && q.explanation && (
                      <p className="text-xs text-dark-muted mt-3 pt-3 border-t border-dark-border">
                        <span className="font-semibold text-primary">Explanation:</span> {q.explanation}
                      </p>
                    )}
                  </div>
                )
              })}

              <div className="flex justify-end gap-3 pt-2">
                {!quizSubmitted ? (
                  <button
                    onClick={() => setQuizSubmitted(true)}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium px-6 py-2.5 rounded-xl text-sm transition-all"
                  >
                    Submit Quiz & Check Score
                  </button>
                ) : (
                  <div className="flex items-center gap-4">
                    <span className="text-sm font-semibold text-emerald-400">
                      Score:{' '}
                      {
                        quizQuestions.filter((q, i) => quizSelectedAnswers[i] === q.correct).length
                      }{' '}
                      / {quizQuestions.length}
                    </span>
                    <button
                      onClick={handleGenerateQuiz}
                      className="bg-primary hover:bg-primary/90 text-white font-medium px-4 py-2 rounded-xl text-xs flex items-center gap-1.5"
                    >
                      <RotateCcw size={14} /> Try Another
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Flashcards */}
      {tab === 'flashcards' && (
        <div className="space-y-6">
          <div className="glass rounded-2xl p-6 border border-dark-border flex flex-col sm:flex-row gap-4 items-center">
            <div className="flex-1 w-full">
              <label className="text-xs text-dark-muted block mb-1">Subject / Concept for Flashcards</label>
              <input
                value={flashcardTopic}
                onChange={(e) => setFlashcardTopic(e.target.value)}
                placeholder="e.g. Operating Systems"
                className="w-full bg-dark-lighter border border-dark-border rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>
            <button
              onClick={handleGenerateFlashcards}
              disabled={flashcardLoading}
              className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-white font-medium px-6 py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 transition-all mt-auto"
            >
              {flashcardLoading ? <Loader2 size={16} className="animate-spin" /> : <Lightbulb size={16} />}
              Generate Flashcards
            </button>
          </div>

          {flashcardError && (
            <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{flashcardError}</p>
          )}
          {flashcards.length === 0 && !flashcardError && !flashcardLoading && (
            <div className="glass rounded-2xl border border-dark-border p-10 text-center text-sm text-dark-muted">
              Choose a subject or concept and generate your first set of flashcards.
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {flashcards.map((c, i) => {
              const isFlipped = revealedCards[i]
              return (
                <div
                  key={i}
                  onClick={() => setRevealedCards({ ...revealedCards, [i]: !isFlipped })}
                  className={`glass rounded-2xl p-6 min-h-[220px] flex flex-col items-center justify-center text-center cursor-pointer border transition-all duration-300 ${
                    isFlipped ? 'border-primary bg-primary/10' : 'border-dark-border hover:border-primary/50'
                  }`}
                >
                  <p className="text-xs uppercase tracking-wider text-dark-muted mb-2">
                    {isFlipped ? 'Answer / Concept' : 'Question / Term'}
                  </p>
                  <p className="text-base font-semibold px-2">{isFlipped ? c.back : c.front}</p>
                  <span className="text-[11px] text-primary/80 mt-4 font-medium">
                    {isFlipped ? 'Click to show question' : 'Click to reveal answer'}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
