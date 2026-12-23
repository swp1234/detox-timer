// 디지털 디톡스 타이머 앱
class DetoxTimer {
    constructor() {
        this.selectedMinutes = 30;
        this.remainingSeconds = 0;
        this.totalSeconds = 0;
        this.timerInterval = null;
        this.isRunning = false;
        this.entrySurface = this.getEntrySurface();
        this.timerStartSent = false;
        this.timerOutcomeSent = false;

        // 통계 데이터
        this.stats = this.loadStats();
        this.history = this.loadHistory();
        this.badges = this.loadBadges();

        // 동기부여 명언, 타이머 메시지, 호흡 텍스트를 i18n으로 로드
        this.motivationMessages = [];
        this.timerMessages = [];
        this.breathTexts = [];
        this.breathIndex = 0;
        
        this.init();
    }
    
    async init() {
        try {
            // 테마 초기화
            this.initTheme();
            
            // i18n 초기화 먼저 수행 (동기적으로)
            await this.initI18nSync();
            this.applyEntryPreset();

            // 그 다음 UI 초기화
            this.bindEvents();
            this.updateStats();
            this.renderWeeklyHeatmap();
            this.loadQuotableQuote();
            this.registerServiceWorker();
            this.checkAndAwardBadges();
            this.showRandomMotivation();
            this.preserveLanguageLinks();
            this.track('detox_timer_view');

            // 모든 초기화 완료 후 로딩 화면 제거
            this.hideLoadingScreen();
        } catch (error) {
            console.error('Initialization error:', error);
            // 에러 발생해도 로딩 화면은 제거
            this.hideLoadingScreen();
        }
    }

    getEntrySurface() {
        try {
            const source = new URLSearchParams(window.location.search || '').get('source') || '';
            const allowed = new Set(['es_dopamine_detox_primary', 'es_dopamine_detox_quick', 'es_dopamine_detox_footer']);
            return allowed.has(source) ? source : 'direct';
        } catch (error) {
            return 'direct';
        }
    }

    applyEntryPreset() {
        try {
            const requested = Number.parseInt(new URLSearchParams(window.location.search || '').get('minutes'), 10);
            const allowed = [5, 10, 15, 30, 60, 120];
            if (!allowed.includes(requested)) return;
            this.selectedMinutes = requested;
            document.querySelectorAll('.time-btn').forEach(button => {
                button.classList.toggle('selected', Number.parseInt(button.dataset.minutes, 10) === requested);
            });
            document.getElementById('custom-minutes').value = '';
        } catch (error) {}
    }

    track(name, params = {}) {
        if (typeof gtag !== 'function') return;
        gtag('event', name, {
            event_category: 'detox_timer',
            entry_surface: this.entrySurface,
            content_locale: typeof i18n !== 'undefined' ? i18n.getCurrentLanguage() : 'en',
            transport_type: 'beacon',
            ...params
        });
    }

    initTheme() {
        const savedTheme = localStorage.getItem('theme') || 'light';
        document.documentElement.setAttribute('data-theme', savedTheme);
        const themeToggle = document.getElementById('theme-toggle');
        if (themeToggle) {
            themeToggle.textContent = savedTheme === 'light' ? '🌙' : '☀️';
        }
    }

    hideLoadingScreen() {
        const loader = document.getElementById('app-loader');
        if (loader) {
            // hidden 클래스를 추가하여 CSS 전환 효과 적용
            loader.classList.add('hidden');
            // 전환 완료 후 완전히 제거
            const delay = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 10 : 300;
            setTimeout(() => {
                loader.style.display = 'none';
            }, delay);
        }
    }

    async initI18nSync() {
        try {
            if (typeof i18n !== 'undefined') {
                const currentLang = i18n.getCurrentLanguage();

                // 번역 로드 (비동기, await 필수)
                await this.initI18nAsync();

                // 언어 선택기 활성화 표시
                setTimeout(() => {
                    const langBtn = document.querySelector(`[data-lang="${currentLang}"]`);
                    if (langBtn) langBtn.classList.add('active');
                }, 100);

                // UI 업데이트
                this.setupLanguageSelector();
            }
        } catch (e) {
            console.warn('i18n initialization issue:', e.message);
        }
    }

    async initI18nAsync() {
        try {
            if (typeof i18n === 'undefined') {
                console.warn('i18n not available');
                return false;
            }
            const currentLang = i18n.getCurrentLanguage();
            const loaded = await i18n.loadTranslations(currentLang);
            if (loaded) {
                i18n.updateUI();
                // i18n 로드 후 다국어 콘텐츠 배열 초기화
                this.loadI18nMessages();
                return true;
            }
            return false;
        } catch (e) {
            console.error('Failed to load i18n translations:', e);
            return false;
        }
    }

    loadI18nMessages() {
        try {
            if (typeof i18n === 'undefined') {
                console.warn('i18n not available for messages');
                return;
            }
            // 동기부여 명언 배열 로드
            const motivationMessages = i18n.t('motivation.messages');
            if (Array.isArray(motivationMessages)) {
                this.motivationMessages = motivationMessages;
            }

            // 타이머 메시지 배열 로드
            const timerMessages = i18n.t('messages.timer');
            if (Array.isArray(timerMessages)) {
                this.timerMessages = timerMessages;
            }

            // 호흡 텍스트 배열 로드
            const breathTexts = i18n.t('breath.texts');
            if (Array.isArray(breathTexts)) {
                this.breathTexts = breathTexts;
            }
        } catch (e) {
            console.warn('Failed to load i18n messages:', e.message);
        }
    }

    setupLanguageSelector() {
        const langToggle = document.getElementById('lang-toggle');
        const langMenu = document.getElementById('lang-menu');
        const langOptions = document.querySelectorAll('.lang-option');

        langToggle.addEventListener('click', () => {
            langMenu.classList.toggle('hidden');
        });

        document.addEventListener('click', (e) => {
            if (!e.target.closest('.language-selector')) {
                langMenu.classList.add('hidden');
            }
        });

        langOptions.forEach(option => {
            option.addEventListener('click', async () => {
                const lang = option.getAttribute('data-lang');
                await i18n.setLanguage(lang);
                // 언어 변경 후 메시지 배열도 리로드
                this.loadI18nMessages();
                this.updateStats();
                this.renderWeeklyHeatmap();
                this.preserveLanguageLinks();
                if (document.getElementById('complete-screen')?.classList.contains('active')) {
                    this.renderCuratedResources(this.lastSuccess);
                }
                langOptions.forEach(opt => opt.classList.remove('active'));
                option.classList.add('active');
                langMenu.classList.add('hidden');
            });
        });
    }
    
    bindEvents() {
        // 시간 선택 버튼
        document.querySelectorAll('.time-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.selectTime(e.target));
        });
        
        // 커스텀 시간 입력
        document.getElementById('custom-minutes').addEventListener('input', (e) => {
            const value = parseInt(e.target.value);
            if (value > 0 && value <= 480) {
                this.selectedMinutes = value;
                document.querySelectorAll('.time-btn').forEach(btn => {
                    btn.classList.remove('selected');
                });
            }
        });
        
        // 시작 버튼
        document.getElementById('start-btn').addEventListener('click', () => this.startTimer());
        
        // 포기 버튼
        document.getElementById('give-up-btn').addEventListener('click', () => this.giveUp());
        
        // 다시 시작 버튼
        document.getElementById('restart-btn').addEventListener('click', () => this.restart());

        // 스토리 카드 저장
        const saveBtn = document.getElementById('saveCardBtn');
        if (saveBtn) saveBtn.addEventListener('click', () => this.saveStoryCard());
        
        // 테마 토글 버튼
        const themeToggle = document.getElementById('theme-toggle');
        if (themeToggle) {
            themeToggle.addEventListener('click', () => {
                const current = document.documentElement.getAttribute('data-theme');
                const next = current === 'light' ? 'dark' : 'light';
                document.documentElement.setAttribute('data-theme', next);
                localStorage.setItem('theme', next);
                themeToggle.textContent = next === 'light' ? '🌙' : '☀️';
            });
        }

    }
    
    selectTime(btn) {
        document.querySelectorAll('.time-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.selectedMinutes = parseInt(btn.dataset.minutes);
        document.getElementById('custom-minutes').value = '';
    }
    
    startTimer() {
        this.totalSeconds = this.selectedMinutes * 60;
        this.remainingSeconds = this.totalSeconds;
        this.isRunning = true;
        if (!this.timerStartSent) {
            this.timerStartSent = true;
            this.track('detox_timer_start');
        }

        this.showScreen('timer-screen');
        this.updateTimerDisplay();
        this.initProgressRing();

        // 일시정지 버튼 표시
        const pauseBtn = document.getElementById('pause-btn');
        if (pauseBtn) {
            pauseBtn.style.display = 'block';
            pauseBtn.innerHTML = '<span data-i18n="timer.pauseBtn"></span>';
            pauseBtn.firstChild.textContent = this.timerLabel('pauseBtn', '⏸ Pause');
            // One handler for both states: stacked listeners made the second pause resume at once.
            pauseBtn.onclick = () => (this.isRunning ? this.pauseTimer() : this.resumeTimer());
        }

        // 타이머 시작
        this.timerInterval = setInterval(() => this.tick(), 1000);

        // 메시지 변경 인터벌
        this.messageInterval = setInterval(() => this.changeTimerMessage(), 30000);

        // 호흡 가이드 인터벌
        this.breathInterval = setInterval(() => this.updateBreathGuide(), 4000);
    }

    timerLabel(key, fallback) {
        const path = 'timer.' + key;
        const value = typeof i18n !== 'undefined' ? i18n.t(path) : '';
        return value && value !== path ? value : fallback;
    }

    pauseTimer() {
        if (!this.isRunning) return;

        this.isRunning = false;
        this.stopTimer();

        const pauseBtn = document.getElementById('pause-btn');
        if (pauseBtn) {
            pauseBtn.innerHTML = '<span data-i18n="timer.resumeBtn"></span>';
            pauseBtn.firstChild.textContent = this.timerLabel('resumeBtn', '▶ Resume');
        }
    }

    resumeTimer() {
        if (this.isRunning) return;

        this.isRunning = true;
        const pauseBtn = document.getElementById('pause-btn');
        if (pauseBtn) {
            pauseBtn.innerHTML = '<span data-i18n="timer.pauseBtn"></span>';
            pauseBtn.firstChild.textContent = this.timerLabel('pauseBtn', '⏸ Pause');
        }

        // 타이머 재개
        this.timerInterval = setInterval(() => this.tick(), 1000);
        this.messageInterval = setInterval(() => this.changeTimerMessage(), 30000);
        this.breathInterval = setInterval(() => this.updateBreathGuide(), 4000);
    }
    
    tick() {
        if (this.remainingSeconds <= 0) {
            this.completeTimer(true);
            return;
        }
        
        this.remainingSeconds--;
        this.updateTimerDisplay();
        this.updateProgressRing();
    }
    
    updateTimerDisplay() {
        const minutes = Math.floor(this.remainingSeconds / 60);
        const seconds = this.remainingSeconds % 60;
        
        document.getElementById('timer-minutes').textContent = minutes.toString().padStart(2, '0');
        document.getElementById('timer-seconds').textContent = seconds.toString().padStart(2, '0');
    }
    
    initProgressRing() {
        const circle = document.querySelector('.progress-ring-circle');
        const radius = circle.r.baseVal.value;
        const circumference = 2 * Math.PI * radius;
        
        circle.style.strokeDasharray = circumference;
        circle.style.strokeDashoffset = 0;
    }
    
    updateProgressRing() {
        const circle = document.querySelector('.progress-ring-circle');
        const radius = circle.r.baseVal.value;
        const circumference = 2 * Math.PI * radius;
        
        const progress = this.remainingSeconds / this.totalSeconds;
        const offset = circumference * (1 - progress);
        
        circle.style.strokeDashoffset = offset;
        
        // 색상 변경 (시간이 적으면 경고색)
        if (progress < 0.1) {
            circle.style.stroke = '#00b894';  // 거의 완료 - 성공색
        } else if (progress < 0.3) {
            circle.style.stroke = '#fdcb6e';  // 경고색
        }
    }
    
    changeTimerMessage() {
        const messageEl = document.getElementById('timer-message');
        const randomMessage = this.timerMessages[Math.floor(Math.random() * this.timerMessages.length)];
        messageEl.style.opacity = 0;
        setTimeout(() => {
            messageEl.textContent = randomMessage;
            messageEl.style.opacity = 1;
        }, 300);
    }
    
    updateBreathGuide() {
        const breathText = document.querySelector('.breath-text');
        this.breathIndex = (this.breathIndex + 1) % this.breathTexts.length;
        breathText.textContent = this.breathTexts[this.breathIndex];
    }
    
    giveUp() {
        this.stopTimer();
        this.completeTimer(false);
    }
    
    completeTimer(success) {
        this.stopTimer();
        if (!this.timerOutcomeSent) {
            this.timerOutcomeSent = true;
            this.track(success ? 'detox_timer_complete' : 'detox_timer_abort');
        }
        
        // 통계 업데이트
        const elapsedMinutes = Math.floor((this.totalSeconds - this.remainingSeconds) / 60);
        this.updateStatsData(success, elapsedMinutes);
        
        // 결과 화면 표시
        this.showCompletionScreen(success, elapsedMinutes);
        this.showScreen('complete-screen');
    }
    
    showCompletionScreen(success, minutes) {
        const icon = document.getElementById('complete-icon');
        const title = document.getElementById('complete-title');
        const message = document.getElementById('complete-message');
        const resultTime = document.getElementById('result-time');
        const resultStreak = document.getElementById('result-streak');

        const translate = (key, fallback) => {
            if (typeof i18n === 'undefined') return fallback;
            const value = i18n.t(key);
            return value === key ? fallback : value;
        };
        const minuteUnit = translate('time.minutes', 'min');
        const countUnit = translate('time.times', 'times');

        if (success) {
            icon.textContent = translate('complete.success.icon', '🎉');
            title.textContent = translate('complete.success.title', 'Completed');
            message.textContent = translate('complete.success.message', 'Your screen break is complete.');
            // Confetti 효과 재생
            this.createConfetti();
        } else {
            icon.textContent = translate('complete.failed.icon', '⏸️');
            title.textContent = translate('complete.failed.title', 'Session stopped');
            message.textContent = translate('complete.failed.message', 'You can choose a shorter break and try again.');
        }

        resultTime.textContent = `${success ? this.selectedMinutes : minutes} ${minuteUnit}`;
        resultStreak.textContent = `${this.stats.streak} ${countUnit}`;
        this.lastSuccess = Boolean(success);
        this.renderCuratedResources(Boolean(success));
        this.preserveLanguageLinks();
    }

    preserveLanguageLinks() {
        try {
            const lang = (typeof i18n !== 'undefined' && i18n.getCurrentLanguage()) || 'en';
            document.querySelectorAll('.related-grid a').forEach(link => {
                const baseHref = link.getAttribute('data-base-href') || link.getAttribute('href');
                if (!baseHref || baseHref.startsWith('http') || baseHref.startsWith('#')) return;
                const url = new URL(baseHref, window.location.origin);
                url.searchParams.set('lang', lang);
                if (!url.searchParams.has('source')) url.searchParams.set('source', 'detox_timer_result');
                link.setAttribute('href', url.pathname + url.search);
                if (!link.dataset.ctaBound) {
                    link.dataset.ctaBound = 'true';
                    link.addEventListener('click', () => {
                        this.track('content_cta_click', {
                            cta_surface: 'related_tools',
                            destination: link.getAttribute('href'),
                            source: 'detox_timer_result'
                        });
                    });
                }
            });
        } catch (e) {}
    }

    getAmazonDomain(lang) {
        const map = { ja: 'amazon.co.jp', de: 'amazon.de', fr: 'amazon.fr', es: 'amazon.es', hi: 'amazon.in' };
        return map[lang] || 'amazon.com';
    }

    showDetoxToast(msg) {
        let toast = document.getElementById('detoxToast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'detoxToast';
            toast.className = 'detox-toast';
            toast.setAttribute('role', 'status');
            toast.setAttribute('aria-live', 'polite');
            document.body.appendChild(toast);
        }
        toast.textContent = msg;
        toast.classList.add('show');
        clearTimeout(toast._hideTimer);
        toast._hideTimer = setTimeout(() => toast.classList.remove('show'), 2200);
    }

    renderCuratedResources(success) {
        const container = document.getElementById('curated-resources-card');
        if (!container) return;
        const tr = (key, fb) => {
            if (typeof i18n === 'undefined') return fb;
            const val = i18n.t(key);
            return val && val !== key ? val : fb;
        };
        const lang = (typeof i18n !== 'undefined' && i18n.getCurrentLanguage()) || 'en';
        const domain = this.getAmazonDomain(lang);
        const items = [
            {
                key: 'digitalMinimalism',
                asin: '0525536515',
                title: tr('curated.newportTitle', 'Digital Minimalism — Cal Newport'),
                desc: tr('curated.newportDesc', 'Practical philosophy for intentional tech use and rebuilding deep, distraction-free focus.')
            },
            {
                key: 'breakUpPhone',
                asin: '039958112X',
                title: tr('curated.priceTitle', 'How to Break Up with Your Phone — Catherine Price'),
                desc: tr('curated.priceDesc', 'A step-by-step, science-backed 30-day plan to reset your attention and reclaim your calm.')
            }
        ];
        container.innerHTML = `
            <div class="curated-resources-header">
                <h3 class="curated-resources-title">${tr('curated.title', 'Recommended Focus & Digital Wellbeing Books')}</h3>
                <span class="curated-disclosure">${tr('curated.disclosure', 'Affiliate links')}</span>
            </div>
            <p class="curated-resources-subtitle">${tr('curated.subtitle', 'Build lasting focus habits with evidence-backed guides on attention restoration and screen boundaries.')}</p>
            <div class="curated-list">
                ${items.map(item => `
                    <a class="curated-item" href="https://www.${domain}/dp/${item.asin}?tag=dopabrain-20" target="_blank" rel="noopener sponsored nofollow" data-resource-key="${item.key}">
                        <div class="curated-item-top">
                            <span class="curated-item-title">${item.title}</span>
                            <span class="curated-item-cta">${tr('curated.cta', 'View Book ->')}</span>
                        </div>
                        <span class="curated-item-desc">${item.desc}</span>
                    </a>
                `).join('')}
            </div>`;
        container.style.display = 'block';
        container.querySelectorAll('.curated-item').forEach(link => {
            link.addEventListener('click', () => {
                this.track('curated_resource_click', {
                    app_name: 'detox-timer',
                    resource_key: link.getAttribute('data-resource-key'),
                    result_outcome: success ? 'completed' : 'stopped',
                    cta_surface: 'curated_resources'
                });
                if (typeof gtag === 'function') {
                    gtag('event', 'content_cta_click', {
                        cta_type: 'curated_book',
                        destination: link.getAttribute('href'),
                        source: 'detox-timer'
                    });
                }
            });
        });
    }

    saveStoryCard() {
        const canvas = document.getElementById('shareCanvas');
        if (!canvas) return;
        const tr = (key, fb) => {
            if (typeof i18n === 'undefined') return fb;
            const val = i18n.t(key);
            return val && val !== key ? val : fb;
        };
        const lang = (typeof i18n !== 'undefined' && i18n.getCurrentLanguage()) || 'en';
        canvas.width = 1080;
        canvas.height = 1920;
        const ctx = canvas.getContext('2d');

        const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
        grad.addColorStop(0, '#071a16');
        grad.addColorStop(0.5, '#0b2b24');
        grad.addColorStop(1, '#0f2036');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1080, 1920);

        ctx.fillStyle = 'rgba(0, 184, 148, 0.16)';
        ctx.beginPath();
        ctx.arc(880, 260, 260, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.strokeStyle = 'rgba(0, 184, 148, 0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(72, 120, 936, 1680, 44);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#55efc4';
        ctx.font = '700 32px Inter, sans-serif';
        ctx.fillText('DOPABRAIN SCREEN BREAK', 540, 235);

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 54px Inter, sans-serif';
        ctx.fillText(tr('app.title', 'Digital Detox Timer'), 540, 330);

        const iconEl = document.getElementById('complete-icon');
        const titleEl = document.getElementById('complete-title');
        const msgEl = document.getElementById('complete-message');
        const timeEl = document.getElementById('result-time');
        const streakEl = document.getElementById('result-streak');

        ctx.font = '700 130px Inter, sans-serif';
        ctx.fillText(iconEl?.textContent || '🎉', 540, 560);

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 56px Inter, sans-serif';
        ctx.fillText(titleEl?.textContent || tr('complete.success.title', 'Completed'), 540, 720);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '500 32px Inter, sans-serif';
        ctx.fillText(msgEl?.textContent || '', 540, 810);

        ctx.fillStyle = 'rgba(0, 184, 148, 0.14)';
        ctx.beginPath();
        ctx.roundRect(140, 960, 800, 260, 28);
        ctx.fill();

        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 28px Inter, sans-serif';
        ctx.fillText(tr('complete.result.time', 'Detox Time'), 340, 1050);
        ctx.fillText(tr('complete.result.streak', 'Streak'), 740, 1050);

        ctx.fillStyle = '#55efc4';
        ctx.font = '800 52px Inter, sans-serif';
        ctx.fillText(timeEl?.textContent || '', 340, 1140);
        ctx.fillText(streakEl?.textContent || '', 740, 1140);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 30px Inter, sans-serif';
        ctx.fillText('dopabrain.com/detox-timer/', 540, 1700);

        try {
            const link = document.createElement('a');
            link.download = 'detox-timer-card-' + lang + '.png';
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (e) {}

        this.showDetoxToast(tr('share.saved', 'Story card saved (1080×1920)!'));
        this.track('save_image', {
            app_name: 'detox-timer',
            result_outcome: this.lastSuccess ? 'completed' : 'stopped',
            save_surface: 'result_story_1080x1920'
        });
    }

    createConfetti() {
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const confettiCount = 50;
        const colors = ['#ffd700', '#ffeb99', '#00b894', '#55efc4', '#ff6b6b', '#4ecdc4'];

        for (let i = 0; i < confettiCount; i++) {
            const confetti = document.createElement('div');
            confetti.classList.add('confetti');

            const color = colors[Math.floor(Math.random() * colors.length)];
            confetti.style.background = color;

            const leftPos = Math.random() * 100;
            const size = Math.random() * 8 + 5;
            const duration = Math.random() * 1 + 1.5;
            const delay = Math.random() * 0.3;

            confetti.style.left = leftPos + '%';
            confetti.style.width = size + 'px';
            confetti.style.height = size + 'px';
            confetti.style.top = '-10px';
            confetti.style.animationDuration = duration + 's';
            confetti.style.animationDelay = delay + 's';

            document.body.appendChild(confetti);

            // 애니메이션 완료 후 제거
            setTimeout(() => confetti.remove(), (duration + delay) * 1000);
        }
    }
    
    stopTimer() {
        if (this.timerInterval) clearInterval(this.timerInterval);
        if (this.messageInterval) clearInterval(this.messageInterval);
        if (this.breathInterval) clearInterval(this.breathInterval);
        this.isRunning = false;
    }
    
    restart() {
        this.showScreen('setup-screen');
        this.updateStats();
        this.renderWeeklyHeatmap();
        this.showRandomMotivation();
        
        // 프로그레스 링 리셋
        const circle = document.querySelector('.progress-ring-circle');
        circle.style.strokeDashoffset = 0;
        circle.style.stroke = '#00b894';
    }
    
    showScreen(screenId) {
        document.querySelectorAll('.screen').forEach(screen => {
            screen.classList.remove('active');
        });
        document.getElementById(screenId).classList.add('active');
    }
    
    showRandomMotivation() {
        const messageEl = document.getElementById('motivation-text');
        if (!messageEl) return;
        const randomMessage = this.motivationMessages[Math.floor(Math.random() * this.motivationMessages.length)];
        messageEl.style.opacity = 0;
        setTimeout(() => {
            messageEl.textContent = randomMessage;
            messageEl.style.opacity = 1;
        }, 100);
    }
    
    // 통계 관련
    loadStats() {
        const saved = localStorage.getItem('detoxStats');
        if (saved) {
            return JSON.parse(saved);
        }
        return {
            totalSessions: 0,
            successfulSessions: 0,
            totalMinutes: 0,
            streak: 0,
            lastSessionDate: null
        };
    }
    
    saveStats() {
        localStorage.setItem('detoxStats', JSON.stringify(this.stats));
    }
    
    updateStatsData(success, minutes) {
        this.stats.totalSessions++;
        this.stats.totalMinutes += minutes;

        if (success) {
            this.stats.successfulSessions++;

            // 연속 성공 체크
            const today = new Date().toDateString();
            if (this.stats.lastSessionDate === today) {
                // 같은 날 여러 번
            } else {
                const yesterday = new Date();
                yesterday.setDate(yesterday.getDate() - 1);
                if (this.stats.lastSessionDate === yesterday.toDateString()) {
                    this.stats.streak++;
                } else if (this.stats.lastSessionDate !== today) {
                    this.stats.streak = 1;
                }
            }
            this.stats.lastSessionDate = today;
        } else {
            this.stats.streak = 0;
        }

        // 히스토리 저장
        this.saveSessionToHistory(success, minutes);

        this.saveStats();
        this.checkAndAwardBadges();
    }

    // 세션 히스토리 저장
    saveSessionToHistory(success, minutes) {
        const session = {
            date: new Date().toISOString(),
            success: success,
            minutes: minutes,
            targetMinutes: this.selectedMinutes
        };

        this.history.sessions.push(session);

        // 최근 30일만 유지
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        this.history.sessions = this.history.sessions.filter(s =>
            new Date(s.date) > thirtyDaysAgo
        );

        this.saveHistory();
    }

    loadHistory() {
        const saved = localStorage.getItem('detoxHistory');
        if (saved) {
            return JSON.parse(saved);
        }
        return { sessions: [] };
    }

    saveHistory() {
        localStorage.setItem('detoxHistory', JSON.stringify(this.history));
    }
    
    updateStats() {
        document.getElementById('total-sessions').textContent = this.stats.totalSessions;
        
        const successRate = this.stats.totalSessions > 0 
            ? Math.round((this.stats.successfulSessions / this.stats.totalSessions) * 100) 
            : 0;
        document.getElementById('success-rate').textContent = `${successRate}%`;
        
        const totalTime = this.stats.totalMinutes >= 60 
            ? this.formatDuration(Math.floor(this.stats.totalMinutes / 60) * 60)
            : this.formatDuration(this.stats.totalMinutes);
        document.getElementById('total-time').textContent = totalTime;
    }
    
    // Quotable API로 동기부여 명언 가져오기
    async loadQuotableQuote() {
        try {
            const response = await fetch('https://api.quotable.io/quotes/random?tags=inspirational|motivational|wisdom&maxLength=100');
            const data = await response.json();
            if (data && data[0]) {
                const quote = data[0];
                const messageEl = document.getElementById('motivation-text');
                if (messageEl) {
                    messageEl.textContent = `"${quote.content}" - ${quote.author}`;
                }
            }
        } catch (error) {
            // API 실패 시 폴백 메시지 사용
            this.showRandomMotivation();
        }
    }

    // 뱃지 시스템
    loadBadges() {
        const saved = localStorage.getItem('detoxBadges');
        if (saved) {
            return JSON.parse(saved);
        }
        return {
            firstSuccess: false,
            streak7: false,
            streak30: false,
            total10Hours: false,
            total50Sessions: false,
            perfectWeek: false
        };
    }

    saveBadges() {
        localStorage.setItem('detoxBadges', JSON.stringify(this.badges));
    }

    checkAndAwardBadges() {
        let newBadge = false;

        // 첫 성공
        if (!this.badges.firstSuccess && this.stats.successfulSessions >= 1) {
            this.badges.firstSuccess = true;
            newBadge = true;
        }

        // 7일 연속
        if (!this.badges.streak7 && this.stats.streak >= 7) {
            this.badges.streak7 = true;
            newBadge = true;
        }

        // 30일 연속
        if (!this.badges.streak30 && this.stats.streak >= 30) {
            this.badges.streak30 = true;
            newBadge = true;
        }

        // 총 10시간
        if (!this.badges.total10Hours && this.stats.totalMinutes >= 600) {
            this.badges.total10Hours = true;
            newBadge = true;
        }

        // 총 50세션
        if (!this.badges.total50Sessions && this.stats.totalSessions >= 50) {
            this.badges.total50Sessions = true;
            newBadge = true;
        }

        if (newBadge) {
            this.saveBadges();
        }
    }

    getBadgesList() {
        const badges = [
            { id: 'firstSuccess', name: '🌱 첫 성공', desc: '첫 디톡스 완료', unlocked: this.badges.firstSuccess },
            { id: 'streak7', name: '🔥 일주일 연속', desc: '7일 연속 성공', unlocked: this.badges.streak7 },
            { id: 'streak30', name: '💎 한 달 연속', desc: '30일 연속 성공', unlocked: this.badges.streak30 },
            { id: 'total10Hours', name: '⏰ 마스터', desc: '총 10시간 달성', unlocked: this.badges.total10Hours },
            { id: 'total50Sessions', name: '🏆 베테랑', desc: '총 50세션 완료', unlocked: this.badges.total50Sessions }
        ];
        return badges;
    }

    // 배지 렌더링 (히스토리 화면용)
    renderBadges() {
        const badges = this.getBadgesList();
        let html = '<div class="badges-grid">';
        badges.forEach(badge => {
            const className = badge.unlocked ? 'badge unlocked' : 'badge locked';
            html += `
                <div class="${className}">
                    <div class="badge-icon">${badge.unlocked ? badge.name.split(' ')[0] : '🔒'}</div>
                    <div class="badge-name">${badge.name.split(' ')[1]}</div>
                    <div class="badge-desc">${badge.desc}</div>
                </div>
            `;
        });
        html += '</div>';
        return html;
    }

    // 히스토리 화면
    showHistoryScreen() {
        const modal = document.getElementById('history-modal');
        if (!modal) return;

        const content = modal.querySelector('.history-content-body');

        let html = '';

        // 배지 섹션
        html += `
            <div class="badges-section">
                <h3>🏅 업적</h3>
                ${this.renderBadges()}
            </div>
        `;

        // 히스토리 섹션
        if (this.history.sessions.length === 0) {
            html += '<p class="empty-state">아직 기록이 없습니다. 첫 디톡스를 시작해보세요!</p>';
        } else {
            html += '<div class="history-section"><h3>📖 최근 기록</h3>';
            html += '<div class="history-list">';
            const sortedSessions = [...this.history.sessions].reverse().slice(0, 10);

            sortedSessions.forEach(session => {
                const date = new Date(session.date);
                const dateStr = `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${date.getMinutes().toString().padStart(2, '0')}`;
                const statusIcon = session.success ? '✅' : '⏸️';
                const statusText = session.success ? '성공' : '중단';

                html += `
                    <div class="history-item">
                        <span class="history-icon">${statusIcon}</span>
                        <div class="history-info">
                            <div class="history-date">${dateStr}</div>
                            <div class="history-detail">${session.minutes}분 / ${session.targetMinutes}분 목표 - ${statusText}</div>
                        </div>
                    </div>
                `;
            });

            html += '</div></div>';
        }

        content.innerHTML = html;
        modal.classList.add('active');
    }

    closeHistoryScreen() {
        const modal = document.getElementById('history-modal');
        if (modal) {
            modal.classList.remove('active');
        }
    }

    // 언어별 시간 표기 (예: 1시간 20분 / 1 hr 20 min)
    formatDuration(minutes) {
        const lang = i18n.getCurrentLanguage();
        const unit = (value, name) => new Intl.NumberFormat(lang, { style: 'unit', unit: name, unitDisplay: 'short' }).format(value);
        const hours = Math.floor(minutes / 60);
        const rest = minutes % 60;
        if (!hours) return unit(rest, 'minute');
        return rest ? `${unit(hours, 'hour')} ${unit(rest, 'minute')}` : unit(hours, 'hour');
    }

    // 주간 활동 히트맵
    renderWeeklyHeatmap() {
        const container = document.getElementById('weekly-heatmap');
        if (!container) return;

        const dayFormat = new Intl.DateTimeFormat(i18n.getCurrentLanguage(), { weekday: 'short' });
        const today = new Date();

        // 최근 7일 데이터 수집
        const weekData = [];
        for (let i = 6; i >= 0; i--) {
            const date = new Date(today);
            date.setDate(date.getDate() - i);
            const dateStr = date.toDateString();

            // 해당 날짜의 세션 수와 분 수 계산
            const daySessions = this.history.sessions.filter(s => {
                return new Date(s.date).toDateString() === dateStr;
            });
            const totalMin = daySessions.reduce((sum, s) => sum + s.minutes, 0);
            const successCount = daySessions.filter(s => s.success).length;

            weekData.push({
                label: dayFormat.format(date),
                minutes: totalMin,
                sessions: daySessions.length,
                success: successCount,
                isToday: i === 0
            });
        }

        // 레벨 결정 (분 기준)
        function getLevel(minutes) {
            if (minutes === 0) return '';
            if (minutes < 15) return 'level-1';
            if (minutes < 45) return 'level-2';
            return 'level-3';
        }

        let html = '<div class="heatmap-title">' + i18n.t('setup.weekTitle') + '</div>';
        html += '<div class="heatmap-grid">';

        weekData.forEach(day => {
            const levelClass = getLevel(day.minutes);
            const todayClass = day.isToday ? ' today' : '';
            const display = day.minutes > 0 ? this.formatDuration(day.minutes) : '';

            html += `
                <div class="heatmap-day">
                    <span class="heatmap-label">${day.label}</span>
                    <div class="heatmap-cell ${levelClass}${todayClass}">${display}</div>
                </div>
            `;
        });

        html += '</div>';

        // 주간 합산
        const weekTotal = weekData.reduce((sum, d) => sum + d.minutes, 0);
        const weekSessions = weekData.reduce((sum, d) => sum + d.sessions, 0);
        if (weekTotal > 0) {
            html += `<div class="heatmap-streak">${weekSessions} ${i18n.t('time.times')} · ${this.formatDuration(weekTotal)}</div>`;
        }

        container.innerHTML = html;
    }

    // PWA 서비스 워커
    registerServiceWorker() {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('sw.js').catch(() => {
                // 서비스 워커 등록 실패 (개발 환경에서는 정상)
            });
        }
    }
}

// 앱 초기화
document.addEventListener('DOMContentLoaded', async () => {
    try {
        window.detoxTimer = new DetoxTimer();
    } catch (error) {
        console.error('Failed to initialize app:', error);
        // 에러가 발생해도 로딩 화면 제거
        const loader = document.getElementById('app-loader');
        if (loader) {
            loader.style.display = 'none';
        }
    }
});
