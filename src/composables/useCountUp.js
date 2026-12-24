import { ref, watch, onBeforeUnmount } from 'vue'

/**
 * 轻量数字滚动递增动画（用于仪表盘 KPI 卡片）
 * @param {import('vue').Ref<number> | () => number} source 目标数值来源
 * @param {object} options
 * @param {number} [options.duration=650] 动画时长（ms）
 */
export function useCountUp (source, { duration = 650 } = {}) {
  const display = ref(0)
  let rafId = null

  function getTarget () {
    const raw = typeof source === 'function' ? source() : source.value
    const n = Number(raw)
    return Number.isFinite(n) ? n : 0
  }

  function animateTo (target) {
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    const startVal = display.value
    if (startVal === target) return

    const prefersReduced = typeof window !== 'undefined' &&
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced || duration <= 0) {
      display.value = target
      return
    }

    const startTime = performance.now()
    const diff = target - startVal

    const step = (now) => {
      const elapsed = now - startTime
      const t = Math.min(elapsed / duration, 1)
      // easeOutExpo
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t)
      display.value = startVal + diff * eased
      if (t < 1) {
        rafId = requestAnimationFrame(step)
      } else {
        display.value = target
        rafId = null
      }
    }
    rafId = requestAnimationFrame(step)
  }

  watch(source, (val) => {
    const n = Number(val)
    animateTo(Number.isFinite(n) ? n : 0)
  }, { immediate: true })

  onBeforeUnmount(() => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
  })

  return display
}
