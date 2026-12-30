export function truncateText(text: string, maxLength: number, suffix = '...'): string {
  if (text.length <= maxLength) {
    return text;
  }
  return text.substring(0, maxLength - suffix.length) + suffix;
}

export function truncateWords(text: string, maxWords: number): string {
  const words = text.split(/\s+/);
  if (words.length <= maxWords) {
    return text;
  }
  return words.slice(0, maxWords).join(' ') + '...';
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter(word => word.length > 0).length;
}

/** A title as the text of a markdown link: an unescaped bracket would end the link early. */
export function markdownLinkText(title: string): string {
  return title.replace(/[[\]]/g, '\\$&');
}

/** Telegram's Markdown has no escape inside a link, so square brackets become round ones. */
export function telegramLinkText(title: string): string {
  return title.replace(/\[/g, '(').replace(/\]/g, ')');
}
