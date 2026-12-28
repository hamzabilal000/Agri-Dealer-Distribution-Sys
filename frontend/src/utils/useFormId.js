import { useRef } from 'react'

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('')

// One random id for a form that must never save twice. Call renew() when the form opens and after it is saved.
// A retry sends the same id, so the server gives the first answer again and saves nothing new.
export function useFormId() {
  const id = useRef('')
  return {
    renew: () => { id.current = newId() },
    get: () => id.current,
  }
}

// What to show after saving. `number` is the bill number, when there is one.
export const savedText = (data, text, number) => (data.alreadySaved ? `Already saved${number ? ` as ${number}` : ''}. Please check it. Nothing was saved twice.` : text)

export const notSavedText = (err) => err.response?.data?.message || 'No internet or server is not answering. Please press the button again. It will not save twice.'
