(() => {
  function safeUrl(raw) {
    try {
      const url = new URL(String(raw || '').trim());
      if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
      return null;
    } catch {
      return null;
    }
  }

  function renderInline(target, text) {
    const source = String(text || '');
    const tokenPattern = /!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)|`([^`\n]+)`|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|~~([^~\n]+)~~/g;
    let cursor = 0;

    for (const match of source.matchAll(tokenPattern)) {
      if (match.index > cursor) {
        target.append(document.createTextNode(source.slice(cursor, match.index)));
      }

      if (match[2]) {
        const imgSrc = safeUrl(match[2]);
        if (imgSrc) {
          const img = document.createElement('img');
          img.className = 'article-inline-img';
          img.src = imgSrc;
          img.alt = match[1] || '';
          img.loading = 'lazy';
          img.referrerPolicy = 'no-referrer';
          img.addEventListener('error', () => img.remove());
          target.append(img);
        }
      } else if (match[3]) {
        const code = document.createElement('code');
        code.textContent = match[3];
        target.append(code);
      } else if (match[4] && match[5]) {
        const href = safeUrl(match[5]);
        if (href) {
          const link = document.createElement('a');
          link.href = href;
          link.textContent = match[4];
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          target.append(link);
        } else {
          target.append(document.createTextNode(match[4]));
        }
      } else if (match[6]) {
        const strong = document.createElement('strong');
        strong.textContent = match[6];
        target.append(strong);
      } else if (match[7]) {
        const em = document.createElement('em');
        em.textContent = match[7];
        target.append(em);
      } else if (match[8]) {
        const del = document.createElement('del');
        del.textContent = match[8];
        target.append(del);
      }

      cursor = match.index + match[0].length;
    }

    if (cursor < source.length) {
      target.append(document.createTextNode(source.slice(cursor)));
    }
  }

  function splitTableRow(line) {
    const trimmed = String(line || '').trim().replace(/^\|/, '').replace(/\|$/, '');
    return trimmed.split('|').map((cell) => cell.trim());
  }

  function isTableDivider(line) {
    return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(String(line || '').trim());
  }

  function renderMarkdown(target, markdown) {
    target.replaceChildren();
    const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
    let paragraph = [];
    let listEl = null;
    let quoteEl = null;

    const flushParagraph = () => {
      if (!paragraph.length) return;
      const p = document.createElement('p');
      renderInline(p, paragraph.join(' '));
      target.append(p);
      paragraph = [];
    };

    const closeContainers = () => {
      flushParagraph();
      listEl = null;
      quoteEl = null;
    };

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const line = raw.trim();

      if (!line) {
        closeContainers();
        continue;
      }

      if (line.startsWith('```')) {
        closeContainers();
        const codeLines = [];
        while (++i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
        }
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.textContent = codeLines.join('\n');
        pre.append(code);
        target.append(pre);
        continue;
      }

      if (/^[-*_]{3,}$/.test(line)) {
        closeContainers();
        target.append(document.createElement('hr'));
        continue;
      }

      const standaloneImg = line.match(/^!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)$/);
      if (standaloneImg) {
        closeContainers();
        const imgSrc = safeUrl(standaloneImg[2]);
        if (imgSrc) {
          const figure = document.createElement('figure');
          figure.className = 'article-figure';
          const img = document.createElement('img');
          img.src = imgSrc;
          img.alt = standaloneImg[1] || 'Article photograph';
          img.loading = 'lazy';
          img.referrerPolicy = 'no-referrer';
          img.addEventListener('error', () => figure.remove());
          figure.append(img);
          if (standaloneImg[1]) {
            const caption = document.createElement('figcaption');
            caption.textContent = standaloneImg[1];
            figure.append(caption);
          }
          target.append(figure);
        }
        continue;
      }

      if (line.includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
        closeContainers();
        const headers = splitTableRow(line);
        i += 1;
        const rows = [];
        while (i + 1 < lines.length && lines[i + 1].trim().includes('|') && lines[i + 1].trim() !== '') {
          i += 1;
          rows.push(splitTableRow(lines[i]));
        }
        const wrap = document.createElement('div');
        wrap.className = 'table-scroll';
        const table = document.createElement('table');
        const thead = document.createElement('thead');
        const headRow = document.createElement('tr');
        for (const cell of headers) {
          const th = document.createElement('th');
          renderInline(th, cell);
          headRow.append(th);
        }
        thead.append(headRow);
        table.append(thead);
        const tbody = document.createElement('tbody');
        for (const cells of rows) {
          const tr = document.createElement('tr');
          headers.forEach((_, colIdx) => {
            const td = document.createElement('td');
            renderInline(td, cells[colIdx] || '');
            tr.append(td);
          });
          tbody.append(tr);
        }
        table.append(tbody);
        wrap.append(table);
        target.append(wrap);
        continue;
      }

      const heading = line.match(/^(#{1,6})\s+(.+)$/);
      if (heading) {
        closeContainers();
        const level = Math.min(6, Math.max(2, heading[1].length));
        const h = document.createElement(`h${level}`);
        renderInline(h, heading[2]);
        target.append(h);
        continue;
      }

      const quote = line.match(/^>\s?(.*)$/);
      if (quote) {
        flushParagraph();
        listEl = null;
        if (!quoteEl) {
          quoteEl = document.createElement('blockquote');
          target.append(quoteEl);
        }
        if (quote[1].trim()) {
          const p = document.createElement('p');
          renderInline(p, quote[1].trim());
          quoteEl.append(p);
        }
        continue;
      }

      const bullet = line.match(/^[-*+]\s+(.+)$/);
      const numbered = line.match(/^\d+\.\s+(.+)$/);
      if (bullet || numbered) {
        flushParagraph();
        quoteEl = null;
        const tag = bullet ? 'ul' : 'ol';
        if (!listEl || listEl.tagName.toLowerCase() !== tag) {
          listEl = document.createElement(tag);
          target.append(listEl);
        }
        const li = document.createElement('li');
        renderInline(li, (bullet || numbered)[1]);
        listEl.append(li);
        continue;
      }

      listEl = null;
      quoteEl = null;
      paragraph.push(line);
    }

    flushParagraph();
  }

  window.GatitaNewsMarkdown = { render: renderMarkdown, safeUrl };
})();
