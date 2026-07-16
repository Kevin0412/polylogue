import MarkdownIt from 'markdown-it';

/**
 * Renderer for model output. `html: false` escapes any raw HTML in the reply
 * (model text is untrusted), and markdown-it's default link validator already
 * rejects javascript: URLs, so the produced HTML is safe without a sanitizer.
 */
const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
});

// Open links outside the SPA.
const defaultLinkOpen = md.renderer.rules.link_open ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  tokens[idx]!.attrSet('target', '_blank');
  tokens[idx]!.attrSet('rel', 'noopener noreferrer');
  return defaultLinkOpen(tokens, idx, options, env, self);
};

export function renderMarkdown(text: string): string {
  return md.render(text);
}
