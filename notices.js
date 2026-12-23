(() => {
  'use strict';
  const bar = document.querySelector('.notices');
  const link = bar.querySelector('a');
  const status = bar.querySelector('[role=status]');
  const [previous, next, toggle] = bar.querySelectorAll('button');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const messages = [
    ['category-rack', 'Choose a look and try it on camera'],
    ['films', 'Watch the silk move in short films'],
    ['occasion', 'Explore the occasion edit and prices'],
    ['top-collections', 'Find your signature drape'],
    ['rjFooter', 'Plan your visit to Raja Jawli']
  ].map(([id, text]) => ({section:document.getElementById(id), text}));
  let current, timer, visible = false, hovering = false, paused = false;
  function schedule() {
    clearTimeout(timer);
    const controlling = bar.contains(document.activeElement) && document.activeElement !== toggle;
    if (visible && !paused && !hovering && !document.hidden && !reduced.matches &&
        !next.hidden && !controlling && !document.querySelector('dialog[open]')) {
      timer = setTimeout(() => display(1), 6500);
    }
  }
  function display(direction = 0, manual = false) {
    const active = messages.filter(item => item.section && !item.section.hidden);
    bar.hidden = !active.length;
    if (bar.hidden) return clearTimeout(timer);
    previous.hidden = next.hidden = active.length < 2;
    toggle.hidden = reduced.matches || next.hidden;
    const index = (Math.max(0, active.indexOf(current)) + direction + active.length) % active.length;
    if (current !== active[index]) {
      current = active[index];
      link.href = '#' + current.section.id;
      link.firstElementChild.textContent = current.text;
      if (manual) status.textContent = (index + 1) + ' of ' + active.length + '. ' + current.text;
      if (direction && !reduced.matches) {
        link.getAnimations().forEach(animation => animation.cancel());
        link.animate([{opacity:.3,transform:'translateX(' + direction*12 + 'px)'},{opacity:1,transform:'none'}],
          {duration:350,easing:'ease-out'});
      }
    }
    schedule();
  }
  previous.onclick = () => display(-1,true);
  next.onclick = () => display(1,true);
  toggle.onclick = () => {
    paused = !paused;
    if (!paused) hovering = false;
    toggle.setAttribute('aria-label', paused ? 'Play announcements' : 'Pause announcements');
    toggle.querySelector('use').setAttribute('href', paused ? '#play' : '#pause');
    schedule();
  };
  link.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const heading = current.section.querySelector('h2');
    heading.tabIndex = -1;
    heading.focus({preventScroll:true});
    current.section.scrollIntoView({behavior:reduced.matches ? 'instant' : 'smooth'});
  };
  bar.onpointerover = event => {hovering = event.pointerType === 'mouse' && !toggle.contains(event.target); schedule();};
  bar.onpointerleave = () => {hovering = false; schedule();};
  bar.onfocusin = schedule;
  bar.onfocusout = () => queueMicrotask(schedule);
  const changes = new MutationObserver(() => display());
  for (const {section} of messages) {
    if (section) changes.observe(section,{attributeFilter:['hidden']});
  }
  const dialogs = new MutationObserver(schedule);
  document.querySelectorAll('dialog').forEach(dialog => dialogs.observe(dialog,{attributeFilter:['open']}));
  reduced.addEventListener('change', () => display());
  document.addEventListener('visibilitychange', schedule);
  display();
  if (!window.IntersectionObserver) return;
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .6;
    schedule();
  },{threshold:.6}).observe(bar);

  // Start from readable content even if a section opens via a deep link.
  const entrances = new IntersectionObserver(entries => {
    for (const {target,isIntersecting,boundingClientRect} of entries) {
      if (!isIntersecting) continue;
      entrances.unobserve(target);
      if (reduced.matches || boundingClientRect.top < innerHeight*.45 || target.matches(':focus-within')) continue;
      target.animate([{opacity:.4,transform:'translateY(16px)'},{opacity:1,transform:'none'}],
        {duration:600,easing:'cubic-bezier(.2,.78,.22,1)'});
    }
  });
  document.querySelectorAll('.featured-heading,.rack-heading,.rj-chapter > header,.rj-invitation')
    .forEach(node => entrances.observe(node));
})();
