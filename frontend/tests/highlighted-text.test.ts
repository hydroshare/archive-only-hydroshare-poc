import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import HighlightedText from '../src/components/search-results/highlighted-text.vue'

describe('HighlightedText', () => {
  it('shows the text with the hits marked and no extra spaces', () => {
    const wrapper = mount(HighlightedText, { props: { text: 'Snow water snow', hits: ['water'] } })
    expect(wrapper.text()).toBe('Snow water snow')
    expect(wrapper.findAll('mark').map((mark) => mark.text())).toEqual(['water'])
  })

  it('marks every occurrence', () => {
    const wrapper = mount(HighlightedText, { props: { text: 'snow and snow', hits: ['snow'] } })
    expect(wrapper.findAll('mark')).toHaveLength(2)
    expect(wrapper.text()).toBe('snow and snow')
  })

  it('shows plain text without hits', () => {
    const wrapper = mount(HighlightedText, { props: { text: 'Snow' } })
    expect(wrapper.text()).toBe('Snow')
    expect(wrapper.find('mark').exists()).toBe(false)
  })

  it('shows markup in the text as text', () => {
    const text = '<img src=x onerror=alert(1)> water'
    const wrapper = mount(HighlightedText, { props: { text, hits: ['water'] } })
    expect(wrapper.text()).toBe(text)
    expect(wrapper.find('img').exists()).toBe(false)
  })
})
