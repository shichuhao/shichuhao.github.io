(function () {
  'use strict';

  if (window.HomePage) return;

  const LANGUAGES = ['zh', 'en', 'de'];
  const LANGUAGE_KEY = 'portfolio.preferences.v1.language';
  const THEME_KEY = 'portfolio.preferences.v1.theme';
  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

  const UI = {
    zh: {
      pageTitle: '石楚豪 · 个人主页',
      navAbout: '关于我', navEducation: '教育经历', navProjects: '项目经历', navSkills: '技能星图', navContact: '联系方式',
      about: '关于我', education: '教育经历', projects: '项目经历', contact: '联系方式',
      email: 'Email', github: 'GitHub', blog: '博客', viewProject: '查看项目 →',
      languageLabel: '语言', themeLabel: '主题', themeSystem: '系统', themeLight: '浅色', themeDark: '深色',
      avatarAlt: '石楚豪的头像', footer: (year) => `© ${year} 石楚豪 · 使用原生 HTML/CSS 构建`,
      editLink: '编辑链接地址', editAvatar: '更换头像', remove: '删除', addEducation: '+ 添加教育经历', addProject: '+ 添加项目卡片',
      newDate: '起止时间', newSchool: '学校名称', newProgram: '专业名称 · 学位', newProject: '新项目', newProjectDescription: '一句话描述这个项目做了什么。',
      missingTranslation: '此语言尚未填写', invalidUrl: '请输入以 https://、mailto: 或 # 开头的有效链接。', avatarPrompt: '头像图片地址：', linkPrompt: '链接地址：'
    },
    en: {
      pageTitle: 'Chuhao Shi · Personal Website',
      navAbout: 'About', navEducation: 'Education', navProjects: 'Projects', navSkills: 'Skills Map', navContact: 'Contact',
      about: 'About', education: 'Education', projects: 'Projects', contact: 'Contact',
      email: 'Email', github: 'GitHub', blog: 'Website', viewProject: 'View project →',
      languageLabel: 'Language', themeLabel: 'Theme', themeSystem: 'System', themeLight: 'Light', themeDark: 'Dark',
      avatarAlt: 'Portrait of Chuhao Shi', footer: (year) => `© ${year} Chuhao Shi · Built with plain HTML/CSS`,
      editLink: 'Edit link URL', editAvatar: 'Change avatar', remove: 'Remove', addEducation: '+ Add education', addProject: '+ Add project',
      newDate: 'Dates', newSchool: 'School name', newProgram: 'Programme · Degree', newProject: 'New project', newProjectDescription: 'A one-sentence description of this project.',
      missingTranslation: 'This language has not been filled in yet', invalidUrl: 'Enter a valid URL starting with https://, mailto:, or #.', avatarPrompt: 'Avatar image URL:', linkPrompt: 'Link URL:'
    },
    de: {
      pageTitle: 'Chuhao Shi · Persönliche Website',
      navAbout: 'Über mich', navEducation: 'Ausbildung', navProjects: 'Projekte', navSkills: 'Kompetenzkarte', navContact: 'Kontakt',
      about: 'Über mich', education: 'Ausbildung', projects: 'Projekte', contact: 'Kontakt',
      email: 'E-Mail', github: 'GitHub', blog: 'Website', viewProject: 'Projekt ansehen →',
      languageLabel: 'Sprache', themeLabel: 'Darstellung', themeSystem: 'System', themeLight: 'Hell', themeDark: 'Dunkel',
      avatarAlt: 'Porträt von Chuhao Shi', footer: (year) => `© ${year} Chuhao Shi · Erstellt mit reinem HTML/CSS`,
      editLink: 'Link-Adresse bearbeiten', editAvatar: 'Profilbild ändern', remove: 'Entfernen', addEducation: '+ Ausbildung hinzufügen', addProject: '+ Projekt hinzufügen',
      newDate: 'Zeitraum', newSchool: 'Hochschule', newProgram: 'Studiengang · Abschluss', newProject: 'Neues Projekt', newProjectDescription: 'Eine kurze Beschreibung dieses Projekts.',
      missingTranslation: 'Diese Sprache wurde noch nicht ausgefüllt', invalidUrl: 'Gib eine gültige URL ein, die mit https://, mailto: oder # beginnt.', avatarPrompt: 'URL des Profilbilds:', linkPrompt: 'Link-Adresse:'
    }
  };

  function getStored(key) {
    try { return localStorage.getItem(key); } catch (error) { return null; }
  }

  function setStored(key, value) {
    try {
      if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, value);
    } catch (error) { /* Browser storage is optional. */ }
  }

  let language = LANGUAGES.includes(getStored(LANGUAGE_KEY)) ? getStored(LANGUAGE_KEY) : 'zh';
  let themePreference = ['light', 'dark'].includes(getStored(THEME_KEY)) ? getStored(THEME_KEY) : 'system';
  let editing = false;

  function resolvedTheme() {
    return themePreference === 'system' ? (systemTheme.matches ? 'dark' : 'light') : themePreference;
  }

  function applyTheme() {
    document.documentElement.dataset.theme = resolvedTheme();
    document.documentElement.style.colorScheme = resolvedTheme();
  }

  function locale(field) {
    return field && (field[language] || field.zh || '');
  }

  function ui(key) {
    return UI[language][key];
  }

  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function localText(field) {
    const element = createElement('span', 'editable-text', locale(field));
    if (!editing) return element;

    element.contentEditable = 'true';
    element.spellcheck = true;
    if (!field[language]) element.title = ui('missingTranslation');
    element.addEventListener('input', () => { field[language] = element.textContent; });
    return element;
  }

  function isSafeUrl(value, allowFragment) {
    const input = value.trim();
    if (allowFragment && input.startsWith('#')) return input;
    try {
      const parsed = new URL(input);
      return parsed.protocol === 'https:' || parsed.protocol === 'mailto:' ? input : null;
    } catch (error) {
      return null;
    }
  }

  function editUrl(target, key, promptText, allowFragment) {
    const next = window.prompt(promptText, target[key] || '');
    if (next == null) return;
    const safe = isSafeUrl(next, allowFragment);
    if (!safe) {
      window.alert(ui('invalidUrl'));
      return;
    }
    target[key] = safe;
    render();
  }

  function editButton(label, className, callback) {
    const button = createElement('button', className, label);
    button.type = 'button';
    button.setAttribute('data-home-edit-ui', '');
    button.addEventListener('click', callback);
    return button;
  }

  function renderPreferences() {
    const languageSwitch = document.getElementById('language-switch');
    const themeSwitch = document.getElementById('theme-switch');
    languageSwitch.innerHTML = '';
    themeSwitch.innerHTML = '';
    languageSwitch.setAttribute('aria-label', ui('languageLabel'));
    themeSwitch.setAttribute('aria-label', ui('themeLabel'));

    [['zh', '中文'], ['en', 'EN'], ['de', 'DE']].forEach(([value, label]) => {
      const button = createElement('button', 'preference-button', label);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(language === value));
      button.classList.toggle('active', language === value);
      button.addEventListener('click', () => {
        language = value;
        setStored(LANGUAGE_KEY, value);
        render();
      });
      languageSwitch.appendChild(button);
    });

    [['system', ui('themeSystem')], ['light', ui('themeLight')], ['dark', ui('themeDark')]].forEach(([value, label]) => {
      const button = createElement('button', 'preference-button', label);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(themePreference === value));
      button.classList.toggle('active', themePreference === value);
      button.addEventListener('click', () => {
        themePreference = value;
        setStored(THEME_KEY, value === 'system' ? null : value);
        applyTheme();
        renderPreferences();
      });
      themeSwitch.appendChild(button);
    });
  }

  function renderSocialLinks(content) {
    const list = document.getElementById('social-links');
    list.innerHTML = '';
    [['email', ui('email')], ['github', ui('github')], ['blog', ui('blog')]].forEach(([key, label]) => {
      const anchor = createElement('a', '', label);
      anchor.href = content.links[key];
      if (key !== 'email') {
        anchor.target = '_blank';
        anchor.rel = 'noopener';
      }
      list.appendChild(anchor);
      if (editing) list.appendChild(editButton('↗', 'edit-link-btn', () => editUrl(content.links, key, ui('linkPrompt'), false)));
    });
  }

  function renderEducation(content) {
    const list = document.getElementById('education-list');
    list.innerHTML = '';
    content.education.forEach((entry, index) => {
      const item = createElement('li');
      const date = createElement('div', 'timeline-date');
      date.appendChild(localText(entry.date));
      const details = createElement('div', 'timeline-content');
      const school = createElement('h3');
      school.appendChild(localText(entry.school));
      const program = createElement('p');
      program.appendChild(localText(entry.program));
      details.append(school, program);
      item.append(date, details);
      if (editing) item.appendChild(editButton('×', 'edit-remove-btn', () => {
        content.education.splice(index, 1);
        render();
      }));
      list.appendChild(item);
    });

    if (editing) {
      list.after(editButton(ui('addEducation'), 'edit-add-btn', () => {
        content.education.push({
          date: { zh: ui('newDate'), en: UI.en.newDate, de: UI.de.newDate },
          school: { zh: ui('newSchool'), en: UI.en.newSchool, de: UI.de.newSchool },
          program: { zh: ui('newProgram'), en: UI.en.newProgram, de: UI.de.newProgram }
        });
        render();
      }));
    }
  }

  function renderProjects(content) {
    const list = document.getElementById('projects-list');
    list.innerHTML = '';
    content.projects.forEach((project, index) => {
      const card = createElement('article', 'project');
      const title = createElement('h3');
      title.appendChild(localText(project.title));
      const description = createElement('p');
      description.appendChild(localText(project.description));
      const anchor = createElement('a', '', ui('viewProject'));
      anchor.href = project.href;
      anchor.target = '_blank';
      anchor.rel = 'noopener';
      card.append(title, description, anchor);
      if (editing) {
        card.appendChild(editButton('↗', 'edit-link-btn', () => editUrl(project, 'href', ui('linkPrompt'), true)));
        card.appendChild(editButton('×', 'edit-remove-btn', () => {
          content.projects.splice(index, 1);
          render();
        }));
      }
      list.appendChild(card);
    });

    if (editing) {
      list.after(editButton(ui('addProject'), 'edit-add-btn', () => {
        content.projects.push({
          title: { zh: UI.zh.newProject, en: UI.en.newProject, de: UI.de.newProject },
          description: { zh: UI.zh.newProjectDescription, en: UI.en.newProjectDescription, de: UI.de.newProjectDescription },
          href: '#'
        });
        render();
      }));
    }
  }

  function renderContact(content) {
    const list = document.getElementById('contact-list');
    list.innerHTML = '';
    [
      ['📧', ui('email'), 'email', 'mists01213@gmail.com'],
      ['💻', ui('github'), 'github', 'github.com/shichuhao'],
      ['📝', ui('blog'), 'blog', 'shichuhao.github.io']
    ].forEach(([icon, label, key, display]) => {
      const item = createElement('li');
      item.append(`${icon} ${label}：`);
      const anchor = createElement('a', '', display);
      anchor.href = content.links[key];
      if (key !== 'email') {
        anchor.target = '_blank';
        anchor.rel = 'noopener';
      }
      item.appendChild(anchor);
      if (editing) item.appendChild(editButton('↗', 'edit-link-btn', () => editUrl(content.links, key, ui('linkPrompt'), false)));
      list.appendChild(item);
    });
  }

  function removeEditControls() {
    document.querySelectorAll('[data-home-edit-ui]').forEach((element) => element.remove());
  }

  function serializeHomeContent() {
    const data = JSON.stringify(window.HOME_CONTENT, null, 2).replace(/<\/script/gi, '<\\/script');
    return `window.HOME_CONTENT = ${data};\n`;
  }

  function render() {
    const content = window.HOME_CONTENT;
    if (!content) return;
    removeEditControls();
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : language;
    document.title = ui('pageTitle');
    document.getElementById('site-logo').textContent = locale(content.profile.name);
    document.getElementById('nav-about').textContent = ui('navAbout');
    document.getElementById('nav-education').textContent = ui('navEducation');
    document.getElementById('nav-projects').textContent = ui('navProjects');
    document.getElementById('nav-skills').textContent = ui('navSkills');
    document.getElementById('nav-contact').textContent = ui('navContact');
    document.getElementById('profile-avatar').src = content.profile.avatar;
    document.getElementById('profile-avatar').alt = ui('avatarAlt');

    const profileName = document.getElementById('profile-name');
    profileName.innerHTML = '';
    profileName.appendChild(localText(content.profile.name));
    const tagline = document.getElementById('profile-tagline');
    tagline.innerHTML = '';
    tagline.appendChild(localText(content.profile.tagline));
    if (editing) tagline.appendChild(editButton(ui('editAvatar'), 'edit-avatar-btn', () => {
      const next = window.prompt(ui('avatarPrompt'), content.profile.avatar);
      if (next == null) return;
      const safe = isSafeUrl(next, false);
      if (!safe) {
        window.alert(ui('invalidUrl'));
        return;
      }
      content.profile.avatar = safe;
      render();
    }));

    document.getElementById('about-heading').textContent = ui('about');
    const about = document.getElementById('about-content');
    about.innerHTML = '';
    about.appendChild(localText(content.profile.about));
    document.getElementById('education-heading').textContent = ui('education');
    document.getElementById('projects-heading').textContent = ui('projects');
    document.getElementById('contact-heading').textContent = ui('contact');
    document.getElementById('footer-content').textContent = ui('footer')(new Date().getFullYear());

    renderPreferences();
    renderSocialLinks(content);
    renderEducation(content);
    renderProjects(content);
    renderContact(content);
  }

  async function setupEditor() {
    if (!window.EditMode) return;
    await EditMode.init({
      files: [{
        id: 'home-content',
        label: 'home-content.js',
        suggestedName: 'home-content.js',
        mimeType: 'text/javascript',
        serialize: serializeHomeContent
      }]
    });
    EditMode.onChange((unlocked) => {
      editing = unlocked;
      render();
    });
  }

  systemTheme.addEventListener('change', () => {
    if (themePreference === 'system') applyTheme();
  });

  window.HomePage = { render, serializeHomeContent };
  applyTheme();

  document.addEventListener('DOMContentLoaded', () => {
    render();
    setupEditor();
  }, { once: true });
})();
