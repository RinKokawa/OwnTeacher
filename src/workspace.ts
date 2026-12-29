import { computed, reactive, ref } from 'vue'
import { learnerContext, parseDirection, profileOf, type Interview } from './adaptive'
import * as api from './api'
import { schedule, nextTopic, record, recordPractice, markMastered, restoreReview } from './schedule'
import { matchesFormula, teachesLatex, upgradeExercises } from './latex'
import { isGitUnit, labFor, tasks } from './gitTasks'
import { adaptPractice, gitCatalog, placement } from './practice'
import type { repository } from './gitLab'
import type { Review } from './schedule'
import type { Platform } from './resources'
import {
  completed,
  parseQuestions,
  diagnostic,
  parseCards,
  createCourse,
  migrate,
  newGoal,
  parseAnswer,
  parsePlan,
  engines,
} from './model'
import { examPlan, examContext, parseExam } from './exam'
import type { Card, Lesson, Selection, Engine, Outline, StudyTask, Message, Response } from './model'

export function useWorkspace() {
  const lessons = ref<Lesson[]>([])
  const activeId = ref('')
  const overview = ref(false)
  const review = ref<{
    id: string
    unit: number
    offset: number
    answered: boolean
    rotation: number
    catchUp?: boolean
  } | null>(null)
  const currentId = computed(() => review.value?.id ?? activeId.value)
  const sorted = computed(() =>
    lessons.value.filter((item) => !item.deletedAt).sort((a, b) => b.updated - a.updated),
  )
  const trash = computed(() =>
    lessons.value.filter((item) => item.deletedAt).sort((a, b) => b.deletedAt! - a.deletedAt!),
  )
  const moving = ref(false)
  const course = computed(() => sorted.value.find((x) => x.id === currentId.value))
  const chapter = computed(() => review.value?.unit ?? course.value?.current ?? 0)
  const unit = computed(() => course.value?.units[chapter.value])
  const screen = ref<'loading' | 'setup' | 'goal' | 'assess' | 'plan' | 'study'>('loading')
  const root = ref(''),
    fatal = ref(''),
    saveError = ref(''),
    notice = ref('')
  const available = ref<Engine[]>([])
  const selection = ref<Selection>({ provider: 'pi', model: '' })
  const connected = computed(
    () => api.desktop && available.value.includes(selection.value.provider),
  )
  const pending = reactive<Record<string, StudyTask | 'exam' | 'materials' | undefined>>({})
  const examError = reactive<Record<string, string | undefined>>({})
  const generating = reactive<Record<string, Message | undefined>>({})
  const failures = reactive<Record<string, { task: StudyTask; text: string } | undefined>>({})
  const notes = reactive<Record<string, string>>({})
  const busy = ref(0)
  const draft = ref(newGoal())
  const interview = ref<Interview>([])
  const interviewing = ref(false)
  const topics = ref<string[]>([])
  const confirmedGoal = ref('')
  function chooseTopic(topic: string) {
    if (!topics.value.includes(topic) || planning.value) return
    draft.value.goal = topic
    confirmedGoal.value = topic
    planError.value = ''
  }
  const draftProfile = computed(() => profileOf(interview.value))
  function resetInterview() {
    topics.value = []
    confirmedGoal.value = ''
    interview.value = []
    planError.value = ''
  }
  async function checkDirection(wantsInterview: boolean) {
    const goal = draft.value.goal.trim()
    if (!goal || planning.value || !connected.value || screen.value !== 'goal') return
    resetAssessment()
    interviewing.value = planning.value = true
    try {
      const raw = await api.ask({ ...selection.value, goal, id: draftId.value, task: wantsInterview ? 'interview' : 'explore' })
      const result = parseDirection(raw, wantsInterview)
      topics.value = result.topics
      interview.value = result.questions
      confirmedGoal.value = topics.value.length ? '' : goal
      return !topics.value.length
    } catch (e) {
      planError.value = String(e)
    } finally {
      interviewing.value = planning.value = false
    }
  }
  const plan = ref<Outline>({ title: '', level: '', units: [] })
  const responses = ref<Response[]>([])
  const questionIndex = ref(0)
  const questionList = computed(() => diagnostic(responses.value))
  const activeQuestion = computed(() => responses.value[questionIndex.value])
  const draftId = ref(crypto.randomUUID())
  const planError = ref(''),
    planning = ref(false),
    starting = ref(false)
  const platform = ref<Platform>('auto')
  const screenMaterials = ref(true)
  function setScreenMaterials(value: boolean) {
    screenMaterials.value = value
    remember()
  }
  const now = ref(Date.now())
  const daily = computed(() => schedule(sorted.value, now.value))
  const next = computed(() =>
    nextTopic(
      sorted.value,
      sorted.value.find((s) => s.id === activeId.value),
    ),
  )
  const reviewCard = computed(() =>
    review.value ? unit.value?.learning?.cards[review.value.offset] : undefined,
  )
  function refreshClock() {
    now.value = Date.now()
  }
  function setPlatform(value: Platform) {
    platform.value = value
    remember()
  }
  function showOverview() {
    refreshClock()
    overview.value = true
  }
  type Destination = 'new' | { id: string; index: number }
  let afterReview: Destination | undefined
  // Check at navigation boundaries, not on a timer: never replace an in-progress answer.
  function requireReview(destination?: Destination) {
    refreshClock()
    const first = daily.value.due[0]
    if (!first) return false
    if (destination) afterReview = destination
    screen.value = 'study'
    overview.value = false
    if (!review.value || review.value.catchUp) openReview(first)
    if (destination) toast(`先完成到期复习（剩 ${daily.value.due.length} 题），再${destination === 'new' ? '新建课程' : '进入所选章节'}`)
    return true
  }
  function finishReview() {
    review.value = null
    if (requireReview()) return
    const destination = afterReview
    afterReview = undefined
    if (destination === 'new') newCourse()
    else if (destination) {
      const item = sorted.value.find(s => s.id === destination.id)
      if (item) select(item, destination.index)
    }
  }
  function continueToday() {
    // Keep the answer order and any explanation open when returning from the overview.
    if (review.value) {
      if (!review.value.catchUp || !requireReview()) overview.value = false
    } else resumeDay()
  }
  function openReview(entry: Review) {
    overview.value = false
    review.value = {
      id: entry.item.id,
      unit: entry.unit,
      offset: entry.offset,
      answered: false,
      rotation: entry.memory.attempts % Math.max(1, entry.card.options.length),
    }
  }
  function resumeDay() {
    if (requireReview()) return
    overview.value = false
    review.value = null
    const step = next.value
    if (step) select(step.item, step.unit)
  }
  function practice() {
    const learn = unit.value?.learning
    if (!learn || learn.phase !== 'read' || requireReview()) return
    if (learn.cards[learn.cursor].readingOnly) {
      finishCard(course.value!)
      return
    }
    learn.phase = 'quiz'
    void commit(course.value!)
  }
  function catchUp(index: number) {
    if (requireReview()) return true
    const item = course.value!
    const learn = item.units[index]?.learning
    if (learn?.phase !== 'done') return false
    const offset = learn.cards.findIndex(card => !card.readingOnly && card.formula && !card.formula.last && card.memory?.masteredAt == null)
    if (offset < 0) return false
    review.value = { id: item.id, unit: index, offset, rotation: 0, answered: false, catchUp: true }
    return true
  }
  function respond(choice: number | string | ReturnType<typeof repository>) {
    const learn = unit.value?.learning
    if (!learn) return
    const current = review.value
    if (current ? current.answered : learn.phase !== 'quiz') return
    const card = learn.cards[current?.offset ?? learn.cursor]
    refreshClock()
    const lab = labFor(course.value!, unit.value!, card)
    if (lab) {
      if (typeof choice !== 'object' || !tasks[lab].done(choice)) return
      card.memory = recordPractice(card, !card.gitAssisted, now.value)
      delete card.gitAssisted
    } else if (card.formula) {
      if (typeof choice !== 'string' || !matchesFormula(choice, card.formula.target)) return
      card.memory = recordPractice(card, !card.formula.assisted, now.value)
      card.formula.last = choice
      delete card.formula.assisted
    } else {
      if (typeof choice !== 'number') return
      card.memory = record(card, choice, now.value)
    }
    if (current) current.answered = true
    else learn.phase = 'feedback'
    void commit(course.value!)
  }
  function slash() {
    const item = course.value
    const learn = unit.value?.learning
    const current = review.value
    if (!item || !learn || !current || current.catchUp) return
    const card = learn.cards[current.offset]
    if (!card || card.memory?.masteredAt != null) return
    refreshClock()
    markMastered(card, true, now.value)
    current.answered = true
    void commit(item)
    advance()
    toast('已斩 · 可在课程「···」→「学习档案」中恢复')
  }
  function restore(item: Lesson, card: Card) {
    restoreReview(card)
    refreshClock()
    void commit(item)
    toast('已恢复本题的复习安排')
  }
  function advance() {
    const item = course.value!
    const learn = unit.value?.learning
    if (!learn) return
    if (review.value) {
      if (!review.value.answered) return
      if (review.value.catchUp) {
        if (!catchUp(chapter.value)) {
          review.value = null
          toast('本节手写练习已完成')
        }
        return
      }
      // A due review can supersede a feedback page saved before closing.
      if (learn.phase === 'feedback' && learn.cursor === review.value.offset) finishCard(item)
      finishReview()
      return
    }
    if (learn.phase !== 'feedback') return
    finishCard(item)
    requireReview()
  }
  function finishCard(item: Lesson) {
    const learn = item.units[chapter.value].learning!
    if (learn.cursor < learn.cards.length - 1) {
      learn.cursor++
      learn.phase = 'read'
    } else {
      learn.phase = 'done'
      if (!item.progress.includes(chapter.value)) item.progress.push(chapter.value)
    }
    void commit(item)
  }
  let timer = 0
  const prefKey = () => 'ot.v2.' + root.value
  function remember() {
    localStorage.setItem(
      prefKey(),
      JSON.stringify({ ...selection.value, current: activeId.value, platform: platform.value, screenMaterials: screenMaterials.value }),
    )
  }
  function toast(text: string) {
    clearTimeout(timer)
    notice.value = text
    timer = window.setTimeout(() => (notice.value = ''), 2600)
  }
  function choose(choice: Selection) {
    selection.value = choice
    remember()
    if (screen.value === 'setup') {
      screen.value = course.value ? 'study' : 'goal'
      if (course.value) resumeDay()
    }
  }
  async function init() {
    try {
      const state = await api.loadWorkspace()
      root.value = state.root
      available.value = state.engines.filter((x) => x.available).map((x) => x.name)
      const saved = JSON.parse(localStorage.getItem(prefKey()) || 'null')
      screenMaterials.value = saved?.screenMaterials !== false
      if (['auto', 'bili', 'youtube'].includes(saved?.platform)) platform.value = saved.platform
      for (const l of state.lessons) {
        const note = await api.readNote(l.id)
        const item = migrate(l, note)
        if (item) {
          upgradeExercises(item)
          adaptPractice(item)
          lessons.value.push(item)
          notes[l.id] = note
        }
      }
      activeId.value =
        sorted.value.find((x) => x.id === saved?.current)?.id ?? sorted.value[0]?.id ?? ''
      const known =
        saved &&
        engines.includes(saved.provider) &&
        (!api.desktop || available.value.includes(saved.provider))
      selection.value = known
        ? { provider: saved.provider, model: saved.model }
        : { provider: available.value[0] ?? 'pi', model: '' }
      screen.value = course.value ? 'study' : !known ? 'setup' : 'goal'
      if (screen.value === 'study' && !requireReview()) showOverview()
    } catch (e) {
      fatal.value = String(e)
    }
  }
  const failed = new Map<string, () => Promise<void>>()
  const queue = new Map<string, Promise<boolean>>()
  async function persist(key: string, action: () => Promise<void>) {
    busy.value++
    const task = (queue.get(key) ?? Promise.resolve(true)).then(async () => {
      try {
        await action()
        failed.delete(key)
        if (!failed.size) saveError.value = ''
        return true
      } catch (e) {
        failed.set(key, action)
        saveError.value = '保存失败：' + String(e)
        return false
      } finally {
        busy.value--
      }
    })
    queue.set(key, task)
    const ok = await task
    if (queue.get(key) === task) queue.delete(key)
    return ok
  }
  function retrySave() {
    for (const [key, action] of failed) void persist(key, action)
  }
  function commit(item: Lesson) {
    item.updated = Date.now()
    const copy = JSON.parse(JSON.stringify(item)) as Lesson
    return persist(item.id, () => api.saveLesson(copy))
  }
  function editNote(body: string, id = currentId.value) {
    notes[id] = body
    return persist('note.' + id, () => api.writeNote(id, body))
  }
  async function collect(text: string) {
    const previous = notes[currentId.value]?.trimEnd() || '# ' + course.value!.title
    if (await editNote(previous + '\n\n' + text + '\n')) toast('已加入课程笔记')
  }
  function resetAssessment() {
    draftId.value = crypto.randomUUID()
    responses.value = []
    questionIndex.value = 0
    plan.value = { title: '', level: '', units: [] }
    planError.value = ''
  }
  function newCourse() {
    if (planning.value || starting.value || requireReview('new')) return
    review.value = null
    afterReview = undefined
    resetAssessment()
    resetInterview()
    draft.value = newGoal()
    screen.value = 'goal'
  }
  function changeGoal() {
    if (planning.value || starting.value) return
    resetAssessment()
    screen.value = 'goal'
  }
  function previousQuestion() {
    if (planning.value) return
    planError.value = ''
    if (questionIndex.value > 0) questionIndex.value--
    else changeGoal()
  }
  async function beginAssessment() {
    const goal = draft.value.goal.trim()
    if (!goal || planning.value || !connected.value || screen.value !== 'goal') return
    if (goal !== confirmedGoal.value && (topics.value.length || !(await checkDirection(false)))) return
    resetAssessment()
    planning.value = true
    try {
      const raw = await api.ask({ ...selection.value, goal, id: draftId.value, task: 'assess', context: learnerContext(draftProfile.value) })
      responses.value = parseQuestions(raw)
      screen.value = 'assess'
    } catch (e) {
      planError.value = String(e)
    } finally {
      planning.value = false
    }
  }
  async function answer(unknown = false) {
    if (screen.value !== 'assess' || planning.value || !connected.value) return
    const current = activeQuestion.value
    if (!current) return
    if (unknown) current.answer = null
    else if (current.answer !== null && !current.answer.trim()) return
    planError.value = ''
    responses.value = diagnostic(responses.value)
    if (questionIndex.value < responses.value.length - 1) {
      questionIndex.value++
      return
    }
    await generatePlan()
  }
  async function generatePlan(request = '') {
    if (!completed(responses.value) || planning.value || starting.value || !connected.value) return
    const revision = screen.value === 'plan' ? JSON.stringify({
      request: request.trim() || '重新规划，尝试另一种合理的教学安排',
      previous: plan.value.units.map(({ day, minutes, title }) => ({ day, minutes, title })),
    }) : undefined
    planError.value = ''
    planning.value = true
    try {
      const raw = await api.ask({
        ...selection.value,
        id: draftId.value,
        task: 'plan',
        revision,
        context: learnerContext(draftProfile.value),
        goal: draft.value.goal.trim(),
        responses: responses.value.map((r) => ({
          question: r.question,
          expected: r.expected,
          answer: r.answer?.trim() ?? null,
        })),
      })
      plan.value = parsePlan(raw)
      screen.value = 'plan'
    } catch (e) {
      planError.value = String(e)
    } finally {
      planning.value = false
    }
  }
  async function start() {
    if (
      starting.value || planning.value ||
      screen.value !== 'plan' ||
      !plan.value.units.length ||
      !completed(responses.value)
    )
      return
    starting.value = true
    try {
      const item = createCourse(draftId.value, plan.value, draft.value)
      item.profile = { ...draftProfile.value, placement: placement(responses.value) }
      if (!(await commit(item))) return
      notes[item.id] = ''
      lessons.value.unshift(item)
      select(item)
      resetAssessment()
      resetInterview()
      draft.value = newGoal()
      // Open the external study guide first.
    } finally {
      starting.value = false
    }
  }

  function select(item: Lesson, index = item.current) {
    if (item.deletedAt || requireReview({ id: item.id, index })) return
    afterReview = undefined
    overview.value = false
    review.value = null
    activeId.value = item.id
    if (item.current !== index) {
      item.current = index
      void commit(item)
    }
    screen.value = 'study'
    remember()
  }

  async function moveCourse(item: Lesson, remove: boolean) {
    if (moving.value || !!item.deletedAt === remove) return false
    if (pending[item.id]) throw Error('请等待这门课生成完毕，或先停止生成。')
    if (busy.value || saveError.value) throw Error('请先完成保存，再重试。')
    moving.value = true
    busy.value++
    const deletedAt = remove ? Date.now() : null
    try {
      await api.setTrashed(item, deletedAt)
      item.deletedAt = deletedAt
      if (remove) {
        if (activeId.value === item.id) activeId.value = sorted.value[0]?.id ?? ''
        if (review.value?.id === item.id) finishReview()
        if (!sorted.value.length) newCourse()
      } else if (!course.value) {
        select(item)
      }
      remember()
      toast(remove ? '课程已移入回收站' : '课程已恢复')
      return true
    } finally {
      moving.value = false
      busy.value--
    }
  }

  const unitKey = computed(() => currentId.value + '-' + chapter.value)
  async function rankMaterials(id: string, unit: number, context: string, signal: AbortSignal) {
    if (!connected.value || pending[id] || signal.aborted) throw Error('助教不可用')
    pending[id] = 'materials'
    const stop = () => { void api.cancel(id).catch(() => {}) }
    signal.addEventListener('abort', stop, { once: true })
    try {
      return await api.ask({ ...selection.value, id, unit, task: 'materials', context })
    } finally {
      signal.removeEventListener('abort', stop)
      delete pending[id]
    }
  }
  async function generateExam(item: Lesson) {
    const id = item.id
    if (pending[id] || !connected.value || requireReview()) return false
    const agent = { ...selection.value }
    pending[id] = 'exam'
    examError[id] = undefined
    try {
      if (!(await commit(item))) throw Error('课程未保存，已暂停出卷。')
      const plan = examPlan(item)
      const raw = await api.ask({ ...agent, id, task: 'exam', context: examContext(item, plan) })
      const paper = parseExam(raw, item, plan)
      item.exam = paper
      if (!(await commit(item))) throw Error('试卷已生成但未保存，请重试保存。')
      if (currentId.value !== id || overview.value) toast('「' + item.title + '」试卷已生成')
      return true
    } catch (error) {
      examError[id] = String(error)
      return false
    } finally {
      pending[id] = undefined
    }
  }
  async function run(task: StudyTask, question = '', source?: Message, reading?: { item: Lesson; index: number; page: string }) {
    const item = reading?.item ?? course.value!
    const id = item.id,
      index = reading?.index ?? chapter.value,
      key = id + '-' + index
    if (pending[id] || !connected.value || (task === 'teach' && requireReview())) return
    failures[key] = undefined
    if (source) generating[id] = source
    pending[id] = task
    const agent = { ...selection.value }
    try {
      if (task !== 'teach' && question.trim())
        item.messages.push({ role: 'user', text: question.trim(), unit: index })
      if (!(await commit(item))) throw Error('未能保存课程，已暂停请求。')
      const handwriting = task === 'teach' && teachesLatex(item, item.units[index])
      const git = task === 'teach' && !handwriting && isGitUnit(item, item.units[index])
      const exercise = git ? 'git' : handwriting ? 'formula' : 'choice'
      const request = (context: string) => api.ask({ ...agent, id, task, unit: index, exercise, page: reading?.page,
        drill: source ? item.messages.indexOf(source) : undefined, context })
      const context = (git ? gitCatalog(item, item.units[index]) + '\n' : '') + learnerContext(item.profile, item)
      const raw = await request(context)
      if (task === 'teach') {
        const unit = item.units[index]
        let learning = parseCards(raw, !!unit.body, handwriting, git)
        const originalCards = learning.cards
        if (!adaptPractice(item, { unit, learning })) {
          const avoid = originalCards.map(card => card.gitTask ?? card.formula?.target ?? card.question)
          const retry = await request('上一次全部重复。请改用不同场景和更进阶的任务，避开：' + JSON.stringify(avoid) + '\n' + context)
          learning = parseCards(retry, !!unit.body, handwriting, git)
          if (!adaptPractice(item, { unit, learning })) throw Error('本次练习与已有内容重复，已拦截。请重试生成新任务。')
        }
        unit.learning = learning
        if (!unit.body)
          unit.body = unit.learning.cards
            .map((card) => '## ' + card.title + '\n\n' + card.body)
            .join('\n\n')
      } else if (source) {
        const { drill } = parseAnswer(raw, false)
        if (!drill) throw Error('没有收到完整题目，请再试一次。')
        source.drill = drill
      } else
        item.messages.push({
          role: 'assistant',
          ...agent,
          ...parseAnswer(raw, task === 'lab'),
          unit: index,
        })
      await commit(item)
      if (key !== unitKey.value) toast('「' + item.units[index].title + '」已更新')
    } catch (e) {
      if (source) toast(String(e))
      else failures[key] = { task, text: String(e) }
    } finally {
      pending[id] = undefined
      delete generating[id]
    }
  }
  function retry() {
    const task = failures[unitKey.value]?.task
    if (task) void run(task)
  }
  function importLab(html: string) {
    const item = course.value!
    const msg: Message = { role: 'user', unit: chapter.value, text: '导入 HTML 实验', html }
    item.messages.push(msg)
    void commit(item)
  }
  return reactive({
    sorted,
    overview,
    showOverview,
    continueToday,
    now,
    trash,
    moveCourse,
    moving,
    daily,
    platform,
    setPlatform,
    screenMaterials,
    setScreenMaterials,
    refreshClock,
    practice,
    catchUp,
    respond,
    review,
    reviewCard,
    requireReview,
    next,
    slash,
    restore,
    advance,
    currentId,
    chapter,
    course,
    unit,
    screen,
    root,
    fatal,
    saveError,
    available,
    connected,
    selection,
    pending,
    rankMaterials,
    generateExam,
    examError,
    generating,
    failures,
    notes,
    busy,
    draft,
    plan,
    draftId,
    planError,
    generatePlan,
    planning,
    starting,
    notice,
    unitKey,
    toast,
    choose,
    init,
    commit,
    editNote,
    collect,
    retrySave,
    newCourse,
    interview,
    interviewing,
    topics,
    confirmedGoal,
    chooseTopic,
    beginInterview: () => checkDirection(true),
    resetInterview,
    beginAssessment,
    responses,
    questionIndex,
    activeQuestion,
    questionList,
    answer,
    previousQuestion,
    changeGoal,
    start,
    select,
    run,
    retry,
    importLab,
  })
}
export type Workspace = ReturnType<typeof useWorkspace>
