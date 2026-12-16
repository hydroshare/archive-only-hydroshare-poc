import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import RangeInput from '../src/components/search-results/range-input.vue'
import { createAppVuetify } from '../src/plugins/vuetify'

function mountRange(modelValue: [number, number] = [2015, 2020]) {
  return mount(RangeInput, {
    props: { modelValue, isActive: true, min: 2010, max: 2025 },
    global: { plugins: [createAppVuetify()] },
  })
}

describe('RangeInput', () => {
  it('shows the range in the text fields', () => {
    const inputs = mountRange().findAll('input[type="number"]')
    expect(inputs.map((input) => (input.element as HTMLInputElement).value)).toEqual([
      '2015',
      '2020',
    ])
  })

  it('emits a new range as the start or end is typed, without changing its prop', async () => {
    const modelValue: [number, number] = [2015, 2020]
    const wrapper = mountRange(modelValue)
    const [start, end] = wrapper.findAll('input[type="number"]')

    await start.setValue('2012')
    await end.setValue('2022')

    expect(wrapper.emitted('update:modelValue')).toEqual([[[2012, 2020]], [[2015, 2022]]])
    expect(modelValue).toEqual([2015, 2020])
    expect(wrapper.emitted('end')).toBeUndefined()
  })

  it('emits the ordered and clipped range, then end, on blur', async () => {
    const wrapper = mountRange([2030, 2000])
    await wrapper.find('input[type="number"]').trigger('blur')

    expect(wrapper.emitted('update:modelValue')).toEqual([[[2010, 2025]]])
    expect(wrapper.emitted('end')).toHaveLength(1)
  })

  it('emits the clipped range, then end, on enter', async () => {
    const wrapper = mountRange([2000, 2020])
    await wrapper.findAll('input[type="number"]')[1].trigger('keyup.enter')

    expect(wrapper.emitted('update:modelValue')).toEqual([[[2010, 2020]]])
    expect(wrapper.emitted('end')).toHaveLength(1)
  })

  it('is dimmed when inactive', () => {
    const wrapper = mount(RangeInput, {
      props: { modelValue: [2015, 2020], isActive: false, min: 2010, max: 2025 },
      global: { plugins: [createAppVuetify()] },
    })
    expect(wrapper.findAll('.grayed-out').length).toBeGreaterThan(0)
  })
})
