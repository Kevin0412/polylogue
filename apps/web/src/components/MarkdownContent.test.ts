import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import MarkdownContent from './MarkdownContent.vue';

describe('MarkdownContent', () => {
  it('renders markdown structure from model output', () => {
    const wrapper = mount(MarkdownContent, {
      props: { text: '# 结论\n\n**要点**：\n\n- 甲\n- 乙\n\n```js\nconst x = 1;\n```' },
    });
    expect(wrapper.find('h1').text()).toBe('结论');
    expect(wrapper.find('strong').text()).toBe('要点');
    expect(wrapper.findAll('li')).toHaveLength(2);
    expect(wrapper.find('pre code').text()).toContain('const x = 1;');
  });

  it('escapes raw HTML and refuses javascript: links', () => {
    const wrapper = mount(MarkdownContent, {
      props: { text: '<script>alert(1)</script>\n\n[点我](javascript:alert(1))' },
    });
    expect(wrapper.find('script').exists()).toBe(false);
    expect(wrapper.text()).toContain('<script>alert(1)</script>');
    expect(wrapper.find('a').exists()).toBe(false);
  });

  it('opens real links in a new tab with rel protection', () => {
    const wrapper = mount(MarkdownContent, { props: { text: '[文档](https://example.com)' } });
    const link = wrapper.find('a');
    expect(link.attributes('target')).toBe('_blank');
    expect(link.attributes('rel')).toBe('noopener noreferrer');
  });
});
