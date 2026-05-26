import { useState, useEffect, useRef } from 'react'

/**
 * 标签页状态保持 Hook
 */
export function useTabState<T>(
  tabKey: string,
  initialState: T
): [T, (value: T | ((prev: T) => T)) => void] {
  const storageKey = `tab-state-${tabKey}`
  const initializedRef = useRef(false)
  const componentRef = useRef<{ state: T; setters: Set<React.Dispatch<React.SetStateAction<T>>> }>({
    state: initialState,
    setters: new Set(),
  })

  if (!initializedRef.current) {
    try {
      const saved = sessionStorage.getItem(storageKey)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (parsed !== null && parsed !== undefined) {
          componentRef.current.state = parsed
        }
      }
    } catch (e) {
      console.error('Failed to load state from sessionStorage', e)
    }
    initializedRef.current = true
  }

  const setState = (value: T | ((prev: T) => T)) => {
    const newState = typeof value === 'function'
      ? (value as (prev: T) => T)(componentRef.current.state)
      : value

    componentRef.current.state = newState

    try {
      sessionStorage.setItem(storageKey, JSON.stringify(newState))
    } catch (e) {
      console.error('Failed to save state to sessionStorage', e)
    }

    componentRef.current.setters.forEach((setter) => {
      setter(newState)
    })
  }

  const [, forceUpdate] = useState(initialState)

  useEffect(() => {
    const setter: React.Dispatch<React.SetStateAction<T>> = (value) => {
      if (typeof value === 'function') {
        forceUpdate(value as (prev: T) => T)
      } else {
        forceUpdate(value as T)
      }
    }

    componentRef.current.setters.add(setter)

    return () => {
      componentRef.current.setters.delete(setter)
    }
  }, [])

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === storageKey && e.newValue) {
        try {
          const newState = JSON.parse(e.newValue)
          componentRef.current.state = newState
          forceUpdate(newState)
        } catch (err) {
          console.error('Failed to parse state from storage event', err)
        }
      }
    }

    window.addEventListener('storage', handleStorageChange)
    return () => window.removeEventListener('storage', handleStorageChange)
  }, [storageKey])

  return [componentRef.current.state, setState]
}

// 简化版
export function useTabValue<T>(tabKey: string, initialValue: T): [T, (value: T | ((prev: T) => T)) => void] {
  const [state, setState] = useTabState<{ value: T }>(tabKey, { value: initialValue })

  const stateRef = useRef(state)
  stateRef.current = state

  const updateValue = (newValue: T | ((prev: T) => T)) => {
    if (typeof newValue === 'function') {
      const currentValue = stateRef.current.value
      const computedValue = (newValue as (prev: T) => T)(currentValue)
      setState({ value: computedValue })
    } else {
      setState({ value: newValue })
    }
  }

  return [state.value, updateValue]
}