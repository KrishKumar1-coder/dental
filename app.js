(() => {
  'use strict';

  // Force page to true top on load — eliminates browser "restore scroll" dead zone
  if (window.scrollY > 0) {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  history.scrollRestoration = 'manual';


  /* ========================================================================
     1. AUTOPLAY HERO VIDEO CONTROLLER (VIDEO1.MP4 — HOLDS ON FINAL FRAME)
     ======================================================================== */
  const heroVideo = document.getElementById('hero-video');
  const preloadBar = document.getElementById('preload-bar');
  const preloadFill = document.getElementById('preload-fill');
  const scrollCue = document.getElementById('scroll-cue');
  const heroBottomFill = document.getElementById('hero-bottom-fill');
  const beats = Array.from(document.querySelectorAll('.hero-beat'));

  const BEAT_WINDOWS = [
    { start: -0.05, inEnd: 0.0, outStart: 0.22, end: 0.30 },
    { start: 0.34, inEnd: 0.42, outStart: 0.58, end: 0.66 },
    { start: 0.70, inEnd: 0.78, outStart: 1.05, end: 1.1 },
  ];

  function clamp01(v) {
    return Math.min(1, Math.max(0, v));
  }

  function updateHeroUI(progress) {
    if (heroBottomFill) {
      heroBottomFill.style.transform = `scaleX(${progress.toFixed(4)})`;
    }

    beats.forEach((beat, idx) => {
      const w = BEAT_WINDOWS[idx];
      let opacity = 0;
      let yOffset = 22;

      if (progress >= w.start && progress <= w.end) {
        if (progress < w.inEnd) {
          const t = clamp01((progress - w.start) / Math.max(0.001, w.inEnd - w.start));
          opacity = t;
          yOffset = (1 - t) * 24;
        } else if (progress > w.outStart) {
          const t = clamp01((progress - w.outStart) / Math.max(0.001, w.end - w.outStart));
          opacity = 1 - t;
          yOffset = -t * 22;
        } else {
          opacity = 1;
          yOffset = 0;
        }
      }

      const opStr = opacity.toFixed(3);
      const yStr = yOffset.toFixed(1);
      if (beat._lastOp !== opStr || beat._lastY !== yStr) {
        beat._lastOp = opStr;
        beat._lastY = yStr;
        beat.style.opacity = opStr;
        beat.style.transform = `translate3d(0, ${yStr}px, 0)`;
      }
    });
  }

  if (heroVideo) {
    if (preloadFill) preloadFill.style.width = '60%';

    const markReady = () => {
      if (preloadFill) preloadFill.style.width = '100%';
      setTimeout(() => preloadBar?.classList.add('is-done'), 300);
      if (document.getElementById('intro-screen')) return;
      heroVideo.play().catch(() => {
        const resume = () => {
          heroVideo.play().catch(() => {});
          window.removeEventListener('touchstart', resume);
          window.removeEventListener('click', resume);
        };
        window.addEventListener('touchstart', resume, { once: true, passive: true });
        window.addEventListener('click', resume, { once: true });
      });
    };

    if (heroVideo.readyState >= 2) {
      markReady();
    } else {
      heroVideo.addEventListener('loadeddata', markReady, { once: true });
    }

    let rafRunning = false;
    const syncVideoUI = () => {
      const dur = heroVideo.duration;
      const progress = dur && Number.isFinite(dur) ? clamp01(heroVideo.currentTime / dur) : 0;
      updateHeroUI(progress);
      if (!heroVideo.paused && !heroVideo.ended) {
        requestAnimationFrame(syncVideoUI);
      } else {
        rafRunning = false;
      }
    };

    heroVideo.addEventListener('play', () => {
      if (!rafRunning) {
        rafRunning = true;
        requestAnimationFrame(syncVideoUI);
      }
    });
    heroVideo.addEventListener('ended', () => {
      rafRunning = false;
      updateHeroUI(1);
    });
    window.addEventListener('scroll', () => {
      if (scrollCue) scrollCue.classList.toggle('is-hidden', window.scrollY > 30);
    }, { passive: true });

    updateHeroUI(0);
  }
  /* ========================================================================
     2. HEADER SCROLL STATE (GLASSMORPHIC — APPEARS ONCE SCROLLED)
     ======================================================================== */
  const header = document.getElementById('site-header');
  const menuToggle = document.getElementById('menu-toggle');
  const mobileDrawer = document.getElementById('mobile-drawer');

  function syncHeader() {
    header.classList.add('is-visible');
  }

  window.addEventListener('scroll', syncHeader, { passive: true });
  syncHeader();

  function toggleMobileDrawer() {
    const isOpen = mobileDrawer.classList.toggle('is-open');
    menuToggle?.setAttribute('aria-expanded', String(isOpen));
    mobileDrawer.setAttribute('aria-hidden', String(!isOpen));
    syncHeader();
  }

  menuToggle?.addEventListener('click', toggleMobileDrawer);

  mobileDrawer?.querySelectorAll('a, button').forEach((el) => {
    el.addEventListener('click', () => {
      mobileDrawer.classList.remove('is-open');
      menuToggle.setAttribute('aria-expanded', 'false');
    });
  });


  /* ========================================================================
     3. CINEMATIC INTRO SEQUENCE (BG -> LOGO FROM LEFT -> SCREEN SWIPES LEFT)
     ======================================================================== */
  const introScreen = document.getElementById('intro-screen');
  if (introScreen) {
    document.body.style.overflow = 'hidden';
    if (heroVideo) {
      heroVideo.pause();
      heroVideo.currentTime = 0;
    }
    // 1. Show only background first (0.5s), then gently swipe logo in from left
    setTimeout(() => {
      introScreen.classList.add('is-logo-in');
    }, 500);

    // 2. Swipe the entire intro screen left 1.5s sooner (at 2.2s) and start hero video
    setTimeout(() => {
      document.body.style.overflow = '';
      introScreen.classList.add('is-leaving');
      if (heroVideo) {
        heroVideo.play().catch(() => {});
      }
    }, 2200);

    // 3. Clean up intro element after swipe completes
    setTimeout(() => {
      introScreen.remove();
    }, 3400);
  }

  /* ========================================================================
     4. GSAP + SCROLLTRIGGER ANIMATIONS (D1-D6)
     ======================================================================== */
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isInstagramIAB = /Instagram|FBAN|FBAV/i.test(navigator.userAgent);

  function initScrollAnimations() {
    if (prefersReduced) {
      document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-visible'));
      return;
    }

    if (window.gsap && window.ScrollTrigger) {
      gsap.registerPlugin(ScrollTrigger);

      // Unified alternating Left / Right entrance for all cards across all sections
      const allCards = gsap.utils.toArray(
        '.d-service-card, .d-about-left, .d-about-right, .d-doctor-card, .d-book-card, .d-map-card, .d-info-card'
      );

      const isMobile = window.innerWidth <= 768;
      allCards.forEach((card, idx) => {
        const dist = isInstagramIAB ? 20 : (isMobile ? 28 : 72);
        const fromX = idx % 2 === 0 ? -dist : dist;
        gsap.killTweensOf(card);
        gsap.set(card, { force3D: true });
        gsap.from(card, {
          x: fromX,
          opacity: 0,
          duration: isInstagramIAB ? 0.35 : (isMobile ? 0.55 : 0.68),
          ease: 'power3.out',
          force3D: true,
          clearProps: 'transform,opacity',
          scrollTrigger: { trigger: card, start: 'top 88%', once: true },
        });
      });
    }

    const revealEls = document.querySelectorAll('.reveal');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    revealEls.forEach((el) => observer.observe(el));
  }

  window.addEventListener('DOMContentLoaded', initScrollAnimations);

  /* ========================================================================
     5. ANIMATED METRICS COUNTERS (SPECIFICATION STRIP)
     ======================================================================== */
  const counterEls = document.querySelectorAll('[data-count]');
  const counterObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const target = parseFloat(el.dataset.count || '0');
        const decimals = parseInt(el.dataset.decimals || '0', 10);
        const suffix = el.dataset.suffix || '';
        const duration = 1000;
        const start = performance.now();

        const step = (now) => {
          const t = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - t, 3);
          const val = target * eased;
          el.textContent = (decimals > 0 ? val.toFixed(decimals) : Math.round(val).toLocaleString()) + suffix;
          if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
        counterObserver.unobserve(el);
      });
    },
    { threshold: 0.4 }
  );
  counterEls.forEach((el) => counterObserver.observe(el));

  /* ========================================================================
     6. BOOKING MODAL & D4 ONLINE APPOINTMENT FORM
     ======================================================================== */
  const modal = document.getElementById('booking-modal');
  const closeModalBtn = document.getElementById('close-modal');
  const doneModalBtn = document.getElementById('done-modal');
  const modalFormView = document.getElementById('modal-form-view');
  const modalSuccessView = document.getElementById('modal-success-view');
  const modalBookingForm = document.getElementById('modal-booking-form');
  const contactForm = document.getElementById('contact-form');
  const modalTreatment = document.getElementById('modal-treatment');
  const successSummary = document.getElementById('success-summary');
  const bookingRef = document.getElementById('booking-ref');
  const msgInput = document.getElementById('c-msg');
  const charCount = document.getElementById('char-count');

  msgInput?.addEventListener('input', () => {
    if (charCount) charCount.textContent = `${msgInput.value.length}/300`;
  });

  const todayStr = new Date().toISOString().split('T')[0];
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split('T')[0];
  ['c-date', 'modal-date'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.min = todayStr;
      el.value = tomorrowStr;
    }
  });

  function openModal({ treatment } = {}) {
    modalFormView.hidden = false;
    modalSuccessView.hidden = true;
    if (treatment && modalTreatment) modalTreatment.value = treatment;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function showConfirmation(summaryText, refCode) {
    modalFormView.hidden = true;
    modalSuccessView.hidden = false;
    successSummary.textContent = summaryText;
    bookingRef.textContent = `REF: ${refCode || `SC-${Math.floor(1000 + Math.random() * 9000)}`}`;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  document.querySelectorAll('.open-booking').forEach((btn) => {
    btn.addEventListener('click', () => openModal({ treatment: btn.dataset.treatment }));
  });

  closeModalBtn?.addEventListener('click', closeModal);
  doneModalBtn?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal?.classList.contains('is-open')) closeModal();
  });

  function validateField(input, errEl, checkFn, msg) {
    const valid = checkFn(input.value.trim());
    input.classList.toggle('is-invalid', !valid);
    if (errEl) errEl.textContent = valid ? '' : msg;
    return valid;
  }

  function setSubmitting(btn, isBusy) {
    if (!btn) return;
    btn.disabled = isBusy;
    const label = btn.querySelector('.btn-label');
    const spinner = btn.querySelector('.btn-spinner');
    if (label) label.textContent = isBusy ? 'Submitting...' : 'Book Appointment Now';
    if (spinner) spinner.hidden = !isBusy;
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  async function submitEnquiry(payload) {
    const res = await fetch('/api/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Unable to submit enquiry right now.');
    }
    return data;
  }

  contactForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const hp = contactForm.querySelector('input[name="website"]');
    if (hp && hp.value.trim() !== '') return;

    const nameIn = document.getElementById('c-name');
    const emailIn = document.getElementById('c-email');
    const phoneIn = document.getElementById('c-phone');
    const dateIn = document.getElementById('c-date');
    const bannerErr = document.getElementById('contact-form-error');
    const submitBtn = document.getElementById('contact-submit-btn');

    const okName = validateField(nameIn, document.getElementById('err-c-name'), (v) => v.length >= 2, 'Please enter your full name.');
    const okEmail = validateField(emailIn, document.getElementById('err-c-email'), (v) => emailRegex.test(v), 'Please enter a valid email address.');
    const okPhone = validateField(phoneIn, document.getElementById('err-c-phone'), (v) => v.length >= 7, 'Please enter a valid phone number.');
    const okDate = validateField(dateIn, document.getElementById('err-c-date'), (v) => Boolean(v), 'Please select a preferred date.');

    if (!okName || !okEmail || !okPhone || !okDate) {
      if (bannerErr) bannerErr.hidden = false;
      return;
    }
    if (bannerErr) bannerErr.hidden = true;

    const service = document.getElementById('c-service')?.value || 'Consultation';
    const time = document.getElementById('c-time')?.value || '10:00';
    const message = document.getElementById('c-msg')?.value || '';

    setSubmitting(submitBtn, true);
    try {
      const result = await submitEnquiry({
        name: nameIn.value.trim(),
        email: emailIn.value.trim(),
        phone: phoneIn.value.trim(),
        service,
        date: dateIn.value,
        time,
        message,
        website: '',
      });
      showConfirmation(
        `Thank you, ${nameIn.value.trim()}. Your ${service} request for ${dateIn.value} at ${time} has been received.`,
        result.ref
      );
      contactForm.reset();
      if (charCount) charCount.textContent = '0/300';
      dateIn.value = tomorrowStr;
    } catch (err) {
      if (bannerErr) {
        bannerErr.textContent = err.message || 'Unable to submit your request right now.';
        bannerErr.hidden = false;
      }
    } finally {
      setSubmitting(submitBtn, false);
    }
  });

  modalBookingForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const hp = modalBookingForm.querySelector('input[name="website"]');
    if (hp && hp.value.trim() !== '') return;

    const nameIn = document.getElementById('m-name');
    const emailIn = document.getElementById('m-email');
    const dateIn = document.getElementById('modal-date');
    const submitBtn = document.getElementById('modal-submit-btn');

    const okName = validateField(nameIn, document.getElementById('err-m-name'), (v) => v.length >= 2, 'Please enter your full name.');
    const okEmail = validateField(emailIn, document.getElementById('err-m-email'), (v) => emailRegex.test(v), 'Please enter a valid email address.');
    const okDate = validateField(dateIn, document.getElementById('err-m-date'), (v) => Boolean(v), 'Please select a preferred date.');

    if (!okName || !okEmail || !okDate) return;

    const treatment = modalTreatment?.value || 'Consultation';
    setSubmitting(submitBtn, true);
    try {
      const result = await submitEnquiry({
        name: nameIn.value.trim(),
        email: emailIn.value.trim(),
        service: treatment,
        date: dateIn.value,
        website: '',
      });
      showConfirmation(
        `Thank you, ${nameIn.value.trim()}. Your ${treatment} request for ${dateIn.value} has been received.`,
        result.ref
      );
      modalBookingForm.reset();
      dateIn.value = tomorrowStr;
    } catch (err) {
      showConfirmation(err.message || 'Unable to submit right now. Please try again.', 'ERROR');
    } finally {
      setSubmitting(submitBtn, false);
    }
  });
  /* ========================================================================
     7. SCROLL-TRIGGERED SHOWCASE VIDEOS (VIDEO2 & VIDEO3 — LOAD & PLAY ON VIEW)
     ======================================================================== */
  document.querySelectorAll('.scroll-play-video').forEach((vid) => {
    let hasLoaded = false;
    let hasPlayed = false;
    vid.pause();

    // Begin buffering only when approaching the section so hero & images load fast
    const preloadObs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !hasLoaded) {
          hasLoaded = true;
          vid.preload = 'auto';
          vid.load();
          preloadObs.disconnect();
        }
      },
      { rootMargin: '500px 0px' }
    );
    preloadObs.observe(vid);

    const startPlay = () => {
      if (vid.readyState >= 3) {
        vid.play().catch(() => {});
      } else {
        vid.addEventListener('canplay', () => {
          vid.play().catch(() => {});
        }, { once: true });
      }
    };

    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !hasPlayed) {
            hasPlayed = true;
            if (!hasLoaded) {
              hasLoaded = true;
              vid.preload = 'auto';
              vid.load();
            }
            startPlay();
            obs.unobserve(vid);
          }
        });
      },
      { threshold: 0.35 }
    );
    obs.observe(vid);
  });
})();