(function () {
  const NEWS_CATEGORIES = [
    { name: 'Politics', icon: '🏛️' },
    { name: 'Sports', icon: '⚽' },
    { name: 'Assam', icon: '🌄' },
    { name: 'National', icon: '🇮🇳' },
    { name: 'International', icon: '🌐' },
    { name: 'Entertainment', icon: '🎭' },
    { name: 'Technology', icon: '💻' },
    { name: 'Business', icon: '📊' },
    { name: 'Health', icon: '✚' },
    { name: 'Science', icon: '⚗️' },
    { name: 'Environment', icon: '🌿' },
    { name: 'Government', icon: '🏛️' },
    { name: 'Employment', icon: '💼' }
  ];
  const feedItems = document.getElementById('news-feed-items');
  const feedStatus = document.getElementById('news-feed-status');
  const categoryBar = document.getElementById('news-feed-category-bar');
  const adminSection = document.getElementById('news-admin-section');
  const adminNav = document.getElementById('news-admin-nav');
  const form = document.getElementById('news-admin-form');
  const adminStatus = document.getElementById('news-admin-status');
  const newsAdminEyebrow = document.getElementById('news-admin-eyebrow');
  const newsAdminTitle = document.getElementById('news-admin-title');
  const newsAdminDescription = document.getElementById('news-admin-description');
  const viewTabs = document.querySelectorAll('[data-news-feed-view]');
  const schoolList = document.getElementById('news-feed-school-list');
  let session = null;
  let pendingSubmissionId = '';
  let activeView = 'news';
  let newsItems = [];
  let selectedSchoolId = '';
  let selectedCategory = '';

  function setStatus(element, text, isError) {
    if (!element) return;
    element.textContent = text;
    element.classList.toggle('is-error', Boolean(isError));
  }

  function scrollDistance(carousel) {
    const isMobile = window.matchMedia && window.matchMedia('(max-width: 767px)').matches;
    return isMobile ? carousel.clientWidth : Math.max(220, carousel.clientWidth * 0.8);
  }

  function getYoutubeVideoId(item) {
    if (typeof item.youtubeVideoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(item.youtubeVideoId)) return item.youtubeVideoId;
    const url = String(item.youtubeUrl || '').trim();
    const match = url.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?v=|shorts\/|embed\/))([A-Za-z0-9_-]{11})/i);
    return match ? match[1] : '';
  }

  function formatNewsTimestamp(value) {
    const raw = String(value || '').trim();
    if (!raw) return 'Recently published';
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return raw;
    return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }

  function createNewsArticle(item) {
    const article = document.createElement('article');
    article.className = item.featured ? 'news-feed-card is-featured' : 'news-feed-card';
    const content = document.createElement('div');
    content.className = 'news-feed-content';
    const date = document.createElement('time');
    date.className = 'news-feed-date';
    date.dateTime = item.publishedDate || '';
    date.textContent = formatNewsTimestamp(item.publishedDate);
    date.title = item.publishedDate || '';
    const title = document.createElement('h3');
    title.textContent = item.headline;
    content.append(date, title);

    if (item.mediaType === 'IMAGE' || (item.mediaType === 'YOUTUBE' && !getYoutubeVideoId(item) && item.imageUrl)) {
      if (item.imageUrl) {
        const frame = document.createElement('div');
        frame.className = 'news-feed-image-frame';
        const image = document.createElement('img');
        image.className = 'news-feed-image';
        image.alt = item.headline;
        image.loading = 'lazy';
        image.referrerPolicy = 'no-referrer';
        image.addEventListener('error', () => {
          const fallback = document.createElement('div');
          fallback.className = 'news-feed-media-fallback';
          fallback.setAttribute('role', 'img');
          fallback.setAttribute('aria-label', 'News image unavailable');
          fallback.textContent = 'Image unavailable';
          frame.replaceChildren(fallback);
        }, { once: true });
        frame.appendChild(image);
        article.appendChild(frame);
        image.src = item.imageUrl;
      } else {
        const fallback = document.createElement('div');
        fallback.className = 'news-feed-media-fallback';
        fallback.setAttribute('role', 'img');
        fallback.setAttribute('aria-label', 'News image unavailable');
        fallback.textContent = item.mediaError || 'Image unavailable';
        article.appendChild(fallback);
      }
    } else if (item.mediaType === 'YOUTUBE') {
      const videoId = getYoutubeVideoId(item);
      if (videoId) {
        const frame = document.createElement('div');
        frame.className = 'news-feed-video-frame';
        const createVideoFallback = (className) => {
          const fallback = document.createElement('a');
          fallback.className = className;
          fallback.href = item.youtubeUrl || `https://www.youtube.com/watch?v=${videoId}`;
          fallback.target = '_blank';
          fallback.rel = 'noopener noreferrer';
          const thumbnail = document.createElement('img');
          thumbnail.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
          thumbnail.alt = '';
          thumbnail.loading = 'lazy';
          thumbnail.addEventListener('error', () => thumbnail.remove(), { once: true });
          const label = document.createElement('span');
          label.textContent = 'Open on YouTube';
          fallback.append(thumbnail, label);
          return fallback;
        };
        const frameFallback = createVideoFallback('news-feed-video-error-fallback');
        const video = document.createElement('iframe');
        video.className = 'news-feed-video';
        video.src = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&mute=1&playsinline=1&rel=0&loop=1&playlist=${videoId}`;
        video.title = `Autoplaying video: ${item.headline}`;
        video.loading = 'lazy';
        video.referrerPolicy = 'strict-origin-when-cross-origin';
        video.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
        video.allowFullscreen = true;
        video.addEventListener('error', () => frame.replaceChildren(frameFallback), { once: true });
        frame.appendChild(video);
        article.appendChild(frame);
        const youtubeLink = document.createElement('a');
        youtubeLink.className = 'news-feed-youtube-link';
        youtubeLink.href = item.youtubeUrl || `https://www.youtube.com/watch?v=${videoId}`;
        youtubeLink.target = '_blank';
        youtubeLink.rel = 'noopener noreferrer';
        youtubeLink.textContent = 'Open on YouTube ↗';
        content.appendChild(youtubeLink);
      } else {
        const fallback = document.createElement('div');
        fallback.className = 'news-feed-media-fallback';
        fallback.setAttribute('role', 'img');
        fallback.textContent = item.mediaError || 'Video link unavailable';
        article.appendChild(fallback);
      }
    } else {
      article.classList.add('is-text');
    }

    if (item.category || item.topic || item.author) {
      const metadata = document.createElement('p');
      metadata.className = 'news-feed-metadata';
      metadata.textContent = [item.schoolName, item.category || item.topic, item.author].filter(Boolean).join(' · ');
      content.appendChild(metadata);
    }
    const story = document.createElement('p');
    story.className = 'news-feed-story';
    story.textContent = item.shortDescription;
    content.appendChild(story);

    const dialog = document.createElement('dialog');
    dialog.className = 'news-feed-detail-dialog';
    const dialogTitle = document.createElement('h3');
    dialogTitle.textContent = item.headline;
    const fullDescription = document.createElement('p');
    fullDescription.textContent = item.fullDescription || item.shortDescription;
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'news-feed-dialog-close';
    closeButton.textContent = 'Close';
    closeButton.addEventListener('click', () => {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    });
    dialog.append(dialogTitle, fullDescription);
    if (item.externalLink) {
      const externalLink = document.createElement('a');
      externalLink.href = item.externalLink;
      externalLink.target = '_blank';
      externalLink.rel = 'noopener noreferrer';
      externalLink.textContent = 'Open full story ↗';
      dialog.appendChild(externalLink);
    }
    dialog.appendChild(closeButton);
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) {
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
      }
    });
    const readMore = document.createElement('button');
    readMore.className = 'news-feed-read-more';
    readMore.type = 'button';
    readMore.textContent = 'Read More';
    readMore.addEventListener('click', () => {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    });
    content.appendChild(readMore);
    article.append(content, dialog);
    return article;
  }

  function createScrollButton(direction, label, symbol) {
    const button = document.createElement('button');
    button.className = 'news-feed-scroll-button';
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.textContent = symbol;
    button.addEventListener('click', () => {
      const carousel = document.getElementById('news-feed-carousel');
      if (!carousel) return;
      const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      carousel.scrollBy({
        left: direction * scrollDistance(carousel),
        behavior: reduceMotion ? 'auto' : 'smooth'
      });
    });
    return button;
  }

  function getViewItems(items) {
    if (activeView === 'videos') {
      return items.filter((item) => !item.schoolId && item.mediaType === 'YOUTUBE');
    }
    if (activeView === 'schools') {
      return selectedSchoolId ? items.filter((item) => item.schoolId === selectedSchoolId) : [];
    }
    return items.filter((item) => !item.schoolId);
  }

  function renderNews(items) {
    if (!feedItems) return;
    feedItems.replaceChildren();
    const viewItems = getViewItems(items);
    const visibleItems = selectedCategory
      ? viewItems.filter((item) => [item.category, item.topic].some((value) =>
        String(value || '').trim().toLowerCase() === selectedCategory.toLowerCase()))
      : viewItems;
    if (!visibleItems.length) {
      const empty = document.createElement('p');
      empty.className = 'news-feed-empty';
      empty.textContent = activeView === 'schools' && !selectedSchoolId
        ? 'Choose a school to see its news updates.'
        : selectedCategory
          ? `There are no ${selectedCategory} updates in this view yet.`
          : activeView === 'videos'
            ? 'There are no video updates yet.'
            : activeView === 'schools'
              ? 'There are no news updates for this school yet.'
              : 'There are no news updates yet.';
      feedItems.appendChild(empty);
      return;
    }

    const controls = document.createElement('div');
    controls.className = 'news-feed-controls';
    controls.append(
      createScrollButton(-1, 'Scroll Prayas News left', '←'),
      createScrollButton(1, 'Scroll Prayas News right', '→')
    );
    controls.hidden = visibleItems.length < 2;

    const carousel = document.createElement('div');
    carousel.className = 'news-feed-carousel';
    carousel.id = 'news-feed-carousel';
    carousel.tabIndex = 0;
    carousel.setAttribute('role', 'region');
    carousel.setAttribute('aria-label', 'Prayas News stories');
    for (let index = 0; index < visibleItems.length; index += 4) {
      const page = document.createElement('div');
      page.className = 'news-feed-page';
      visibleItems.slice(index, index + 4).forEach((item) => {
        page.appendChild(createNewsArticle(item));
      });
      carousel.appendChild(page);
    }
    carousel.addEventListener('wheel', (event) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const maxScroll = carousel.scrollWidth - carousel.clientWidth;
      const horizontalDelta = Math.sign(event.deltaY) * Math.max(220, Math.abs(event.deltaY));
      const nextScroll = Math.max(0, Math.min(maxScroll, carousel.scrollLeft + horizontalDelta));
      if (nextScroll === carousel.scrollLeft) return;
      event.preventDefault();
      carousel.scrollLeft = nextScroll;
    }, { passive: false });
    carousel.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const direction = event.key === 'ArrowLeft' ? -1 : 1;
      const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      carousel.scrollBy({
        left: direction * scrollDistance(carousel),
        behavior: reduceMotion ? 'auto' : 'smooth'
      });
    });
    feedItems.append(controls, carousel);
  }

  async function loadNews() {
    if (!feedItems) return;
    if (!window.PACNativeForms) {
      setStatus(feedStatus, 'News updates are temporarily unavailable.', true);
      return;
    }
    setStatus(feedStatus, 'Loading news updates...');
    try {
      const response = await window.PACNativeForms.request('newsFeedList', {});
      if (!Array.isArray(response.news) || !Array.isArray(response.schools)) {
        throw new Error('The news feed returned an invalid response.');
      }
      newsItems = response.news;
      renderSchoolList(response.schools);
      renderNews(newsItems);
      setStatus(feedStatus, '');
    } catch (error) {
      setStatus(feedStatus, error.message || 'Unable to load news updates.', true);
    }
  }

  function createSubmissionId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    if (!window.crypto || typeof window.crypto.getRandomValues !== 'function') {
      throw new Error('Secure submission IDs are unavailable in this browser.');
    }
    const bytes = window.crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  function updateMediaFields() {
    if (!form) return;
    ['IMAGE', 'YOUTUBE'].forEach((type) => {
      const field = form.querySelector(`[data-news-media-field="${type}"]`);
      const input = form.elements[type === 'IMAGE' ? 'imageUrl' : 'youtubeUrl'];
      const isVisible = form.elements.mediaType.value === type;
      field.hidden = !isVisible;
      input.required = isVisible;
      if (!isVisible) input.value = '';
    });
  }

  function setActiveView(view) {
    activeView = view;
    if (view !== 'schools') selectedSchoolId = '';
    viewTabs.forEach((tab) => {
      const isActive = tab.dataset.newsFeedView === view;
      tab.classList.toggle('is-active', isActive);
      tab.setAttribute('aria-pressed', String(isActive));
      if (tab.dataset.newsFeedView === 'schools') {
        tab.setAttribute('aria-expanded', String(view === 'schools'));
      }
    });
    if (schoolList) schoolList.hidden = view !== 'schools';
    if (schoolList) {
      schoolList.querySelectorAll('[data-news-feed-school]').forEach((button) => {
        button.classList.remove('is-active');
        button.setAttribute('aria-pressed', 'false');
      });
    }
  }

  function renderSchoolList(items) {
    if (!schoolList) return;
    schoolList.replaceChildren();
    items.forEach((school) => {
      const button = document.createElement('button');
      button.className = 'news-feed-school-button';
      button.type = 'button';
      button.dataset.newsFeedSchool = school.id;
      button.textContent = school.name;
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => {
        setActiveView('schools');
        selectedSchoolId = school.id;
        button.classList.add('is-active');
        button.setAttribute('aria-pressed', 'true');
        renderNews(newsItems);
      });
      schoolList.appendChild(button);
    });
  }

  function renderCategoryFilters() {
    if (!categoryBar) return;
    categoryBar.replaceChildren();
    const categories = [{ value: '', label: 'All', icon: '📰' }].concat(
      NEWS_CATEGORIES.map((category) => ({
        value: category.name,
        label: category.name,
        icon: category.icon
      }))
    );
    categories.forEach((category) => {
      const button = document.createElement('button');
      button.className = 'news-feed-category-button';
      button.type = 'button';
      button.dataset.newsFeedCategory = category.value;
      button.setAttribute('aria-label', category.label);
      button.setAttribute('aria-pressed', String(selectedCategory === category.value));
      if (selectedCategory === category.value) button.classList.add('is-active');
      const icon = document.createElement('span');
      icon.className = 'news-feed-category-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = category.icon;
      const label = document.createElement('span');
      label.textContent = category.label;
      button.append(icon, label);
      button.addEventListener('click', () => {
        selectedCategory = category.value;
        categoryBar.querySelectorAll('[data-news-feed-category]').forEach((filter) => {
          const isActive = filter.dataset.newsFeedCategory === selectedCategory;
          filter.classList.toggle('is-active', isActive);
          filter.setAttribute('aria-pressed', String(isActive));
        });
        renderNews(newsItems);
      });
      categoryBar.appendChild(button);
    });
  }

  function populateAdminCategories() {
    if (!form) return;
    const categorySelect = form.elements.category;
    NEWS_CATEGORIES.forEach((category) => {
      const option = document.createElement('option');
      option.value = category.name;
      option.textContent = category.name;
      categorySelect.appendChild(option);
    });
  }

  renderCategoryFilters();
  if (feedItems) loadNews();

  viewTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      setActiveView(tab.dataset.newsFeedView);
      renderNews(newsItems);
    });
  });

  if (form) {
    populateAdminCategories();
    updateMediaFields();
    form.addEventListener('input', () => { pendingSubmissionId = ''; });
    form.elements.mediaType.addEventListener('change', () => {
      pendingSubmissionId = '';
      updateMediaFields();
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!session || !['superadmin', 'school-admin'].includes(session.user.role) ||
          (session.user.role === 'school-admin' && !session.user.school)) {
        setStatus(adminStatus, 'Sign in as the Super Admin or a school admin to publish news.', true);
        return;
      }
      if (!form.reportValidity()) return;

      const button = form.querySelector('button[type="submit"]');
      try {
        if (!pendingSubmissionId) pendingSubmissionId = createSubmissionId();
        const submissionId = pendingSubmissionId;
        const publishStatus = form.elements.status.value;
        const mediaType = form.elements.mediaType.value;
        Array.from(form.elements).forEach((element) => { element.disabled = true; });
        button.disabled = true;
        setStatus(adminStatus, 'Publishing news...');
        await window.PACNativeForms.request('newsFeedPublish', {
          token: session.token,
          submissionId,
          headline: form.elements.headline.value,
          description: form.elements.description.value,
          mediaType,
          imageUrl: mediaType === 'IMAGE' ? form.elements.imageUrl.value.trim() : '',
          youtubeUrl: mediaType === 'YOUTUBE' ? form.elements.youtubeUrl.value.trim() : '',
          category: form.elements.category.value.trim(),
          status: form.elements.status.value
        });
        form.reset();
        updateMediaFields();
        pendingSubmissionId = '';
        setStatus(adminStatus, publishStatus === 'DRAFT' ? 'News draft saved.' : 'News published successfully.');
      } catch (error) {
        setStatus(adminStatus, error.message || 'Unable to publish news.', true);
      } finally {
        Array.from(form.elements).forEach((element) => { element.disabled = false; });
      }
    });
  }

  if (adminSection) {
    document.addEventListener('prayas:secure-admin-session', (event) => {
      const current = event.detail;
      const user = current && current.user;
      const canPublish = current && current.token && user &&
        (user.role === 'superadmin' || (user.role === 'school-admin' && user.school));
      session = canPublish ? current : null;
      adminSection.hidden = !session;
      if (adminNav) adminNav.hidden = !session;
      if (newsAdminEyebrow) newsAdminEyebrow.textContent = session && user.role === 'school-admin' ? 'School Admin' : 'Super Admin';
      if (newsAdminTitle) {
        const schoolName = session && user.schoolName ? user.schoolName : session && user.school ? user.school : '';
        newsAdminTitle.textContent = session && user.role === 'school-admin'
          ? `Publish ${schoolName} News`
          : 'Publish Prayas News';
      }
      if (newsAdminDescription) {
        newsAdminDescription.textContent = session && user.role === 'school-admin'
          ? 'Your updates are assigned to your school and appear when visitors select that school in the news feed.'
          : 'Create image, YouTube, or text news for the public homepage and School portal. Drafts stay hidden until published.';
      }
      if (form) {
        form.reset();
        updateMediaFields();
      }
      pendingSubmissionId = '';
      const schoolName = session && user.schoolName ? user.schoolName : session && user.school ? user.school : '';
      setStatus(adminStatus, session && user.role === 'school-admin'
        ? `Publishing as ${schoolName}; visitors see it under this school.`
        : session ? 'Publish an update for Prayas News.' : '');
    });
  }
})();
