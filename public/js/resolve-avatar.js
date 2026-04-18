/**
 * Preset keys from onboarding (data-avatar) → emoji for nav / cards / lists.
 * Keep aligned with public/pages/onboarding.html avatar-grid.
 */
(function (global) {
  const AVATAR_PRESET_EMOJI = {
    'avatar-dev-m': '👨‍💻',
    'avatar-dev-f': '👩‍💻',
    'avatar-student': '🧑‍🎓',
    'avatar-teacher': '👨‍🏫',
    'avatar-scientist': '👩‍🔬',
    'avatar-professional': '🧑‍💼',
  };

  function resolveAvatarDisplay(stored, name) {
    const initial =
      name && String(name).trim()
        ? String(name).trim().charAt(0).toUpperCase()
        : '?';
    if (stored == null || String(stored).trim() === '') return initial;

    const s = String(stored).trim();

    if (AVATAR_PRESET_EMOJI[s]) return AVATAR_PRESET_EMOJI[s];

    if (s.startsWith('avatar-')) return AVATAR_PRESET_EMOJI[s] || '🙂';

    try {
      if (/\p{Extended_Pictographic}/u.test(s)) return s;
    } catch (e) {
      /* older engines */
    }

    if (s.length === 1) return s.toUpperCase();
    return initial;
  }

  function applyNavAvatar(el, stored, name) {
    if (!el) return;
    const label = resolveAvatarDisplay(stored, name);
    el.innerHTML = '';
    el.textContent = label;
    const oneLetter = /^[A-Za-z\u00C0-\u024F?]$/.test(label);
    el.style.fontSize = oneLetter ? '0.8125rem' : '1.25rem';
    el.style.fontWeight = oneLetter ? '700' : '400';
  }

  global.resolveAvatarDisplay = resolveAvatarDisplay;
  global.applyNavAvatar = applyNavAvatar;
})(typeof window !== 'undefined' ? window : global);
