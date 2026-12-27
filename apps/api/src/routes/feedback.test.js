import { describe, expect, test } from 'bun:test'
import { validateAnswers } from './feedback.js'

const questions = [
  { id: 'rating', type: 'rating', label: 'Rating', options: [] },
  { id: 'choice', type: 'choice', label: 'Pilihan', options: ['Cepat', 'Lambat'] },
  { id: 'text', type: 'text', label: 'Detail', options: [] },
]

describe('validateAnswers', () => {
  test('accepts and cleans valid answers', () => {
    const result = validateAnswers(questions, {
      rating: 5,
      choice: 'Cepat',
      text: '  bagus sekali  ',
    })
    expect(result.answers).toEqual({ rating: 5, choice: 'Cepat', text: 'bagus sekali' })
  })

  test('allows missing optional text but defaults it', () => {
    const result = validateAnswers(questions, { rating: 4, choice: 'Lambat' })
    expect(result.answers.text).toBe('')
  })

  test('rejects out-of-range rating, unknown choice, unknown question, long text', () => {
    expect(validateAnswers(questions, { rating: 9, choice: 'Cepat' }).error).toBeTruthy()
    expect(validateAnswers(questions, { rating: 5, choice: 'Bingung' }).error).toBeTruthy()
    expect(
      validateAnswers(questions, { rating: 5, choice: 'Cepat', other: 'x' }).error,
    ).toBeTruthy()
    expect(
      validateAnswers(questions, { rating: 5, choice: 'Cepat', text: 'x'.repeat(501) }).error,
    ).toBeTruthy()
  })
})
