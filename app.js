// ==========================================================================
// DAILY BREW - APP LOGIC (Real-time Report & Brew Processor)
// ==========================================================================

document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const userNameInput = document.getElementById('user-name');
    const cupNameDisplay = document.getElementById('cup-name-display');
    const moodSelector = document.getElementById('mood-selector');
    const todayTasksContainer = document.getElementById('today-tasks-container');
    const tomorrowTasksContainer = document.getElementById('tomorrow-tasks-container');
    const addTodayTaskBtn = document.getElementById('add-today-task-btn');
    const addTomorrowTaskBtn = document.getElementById('add-tomorrow-task-btn');
    const blockersInput = document.getElementById('blockers-input');
    const showEmojiCheckbox = document.getElementById('show-emoji-checkbox');
    const clearFormBtn = document.getElementById('clear-form-btn');
    const frapBtn = document.getElementById('frap-btn');

    // Preview and Tabs
    const tabSlack = document.getElementById('tab-slack');
    const tabTeams = document.getElementById('tab-teams');
    const tabMail = document.getElementById('tab-mail');
    const mockupHeader = document.getElementById('mockup-header');
    const mockupTitle = document.getElementById('mockup-title');
    const previewOutput = document.getElementById('preview-output');
    const copyBtn = document.getElementById('copy-btn');
    const successBanner = document.getElementById('success-banner');

    // --- State Variables ---
    let state = {
        userName: '',
        mood: '☕',
        moodLabel: '通常',
        todayTasks: [],
        tomorrowTasks: [],
        blockers: '',
        showEmoji: true,
        activeFormat: 'slack' // 'slack' | 'teams' | 'mail'
    };

    // --- LocalStorage Keys ---
    const STORAGE_KEY = 'daily_brew_state';

    // --- Initialization ---
    init();

    function init() {
        // Event Listeners
        userNameInput.addEventListener('input', handleNameChange);
        blockersInput.addEventListener('input', handleBlockersChange);
        showEmojiCheckbox.addEventListener('change', handleEmojiToggle);
        
        // Dynamic Task Add Buttons
        addTodayTaskBtn.addEventListener('click', () => {
            addTaskRow(todayTasksContainer, '', 'today');
            updatePreview();
            saveToStorage();
        });
        addTomorrowTaskBtn.addEventListener('click', () => {
            addTaskRow(tomorrowTasksContainer, '', 'tomorrow');
            updatePreview();
            saveToStorage();
        });

        // Tab Switching
        tabSlack.addEventListener('click', () => setFormat('slack'));
        tabTeams.addEventListener('click', () => setFormat('teams'));
        tabMail.addEventListener('click', () => setFormat('mail'));

        // Action Buttons
        copyBtn.addEventListener('click', copyToClipboard);
        clearFormBtn.addEventListener('click', confirmReset);
        frapBtn.addEventListener('click', () => {
            // Frap Click micro-interaction: smooth visual reset but keeps barista name
            resetForm(false);
            frapBtn.style.transform = 'scale(0.85) rotate(360deg)';
            setTimeout(() => {
                frapBtn.style.transform = '';
            }, 300);
        });

        // Mood Selection Buttons
        setupMoodSelector();

        // Load State or Create Defaults
        loadState();
    }

    // --- Setup Functions ---
    function setupMoodSelector() {
        const options = moodSelector.querySelectorAll('.mood-option');
        options.forEach(opt => {
            opt.addEventListener('click', () => {
                options.forEach(o => o.classList.remove('active'));
                opt.classList.add('active');
                state.mood = opt.dataset.mood;
                state.moodLabel = opt.dataset.label;
                updatePreview();
                saveToStorage();
            });
        });
    }

    // --- State Handlers ---
    function handleNameChange(e) {
        state.userName = e.target.value;
        cupNameDisplay.textContent = state.userName.trim() ? `For ${state.userName}` : 'For Guest';
        updatePreview();
        saveToStorage();
    }

    function handleBlockersChange(e) {
        state.blockers = e.target.value;
        updatePreview();
        saveToStorage();
    }

    function handleEmojiToggle(e) {
        state.showEmoji = e.target.checked;
        updatePreview();
        saveToStorage();
    }

    // --- Dynamic Tasks Row Generation ---
    function addTaskRow(container, value = '', type = 'today') {
        const row = document.createElement('div');
        row.className = 'task-item';
        
        // Generate random unique ID for the input accessibility
        const uniqueId = `${type}-task-${Math.random().toString(36).substr(2, 9)}`;

        row.innerHTML = `
            <span class="task-drag-handle" title="ドラッグ">⋮⋮</span>
            <div class="task-input-wrapper">
                <input type="text" id="${uniqueId}" class="input-floating" placeholder=" " value="${value}">
                <label for="${uniqueId}" class="label-floating">タスクを入力 (Input Task)</label>
            </div>
            <button type="button" class="btn btn-danger btn-mini remove-task-btn" title="削除">✕</button>
        `;

        // Listen for input within the dynamically created input
        const input = row.querySelector('.input-floating');
        input.addEventListener('input', () => {
            syncTasksState();
            updatePreview();
            saveToStorage();
        });

        // Listen for remove button
        const removeBtn = row.querySelector('.remove-task-btn');
        removeBtn.addEventListener('click', () => {
            row.style.opacity = '0';
            row.style.transform = 'translateY(10px)';
            setTimeout(() => {
                row.remove();
                syncTasksState();
                updatePreview();
                saveToStorage();
            }, 200);
        });

        container.appendChild(row);
        syncTasksState();
    }

    // Synchronize tasks DOM into the state array
    function syncTasksState() {
        state.todayTasks = [];
        todayTasksContainer.querySelectorAll('.input-floating').forEach(input => {
            if (input.value.trim()) state.todayTasks.push(input.value.trim());
        });

        state.tomorrowTasks = [];
        tomorrowTasksContainer.querySelectorAll('.input-floating').forEach(input => {
            if (input.value.trim()) state.tomorrowTasks.push(input.value.trim());
        });
    }

    // --- Formats & Tab Management ---
    function setFormat(format) {
        state.activeFormat = format;

        // Reset all tabs active class
        tabSlack.classList.remove('active');
        tabTeams.classList.remove('active');
        tabMail.classList.remove('active');

        // Reset mockup header classes
        mockupHeader.classList.remove('teams-style', 'mail-style');

        if (format === 'slack') {
            tabSlack.classList.add('active');
            mockupTitle.textContent = '# daily-report (Slack)';
        } else if (format === 'teams') {
            tabTeams.classList.add('active');
            mockupHeader.classList.add('teams-style');
            mockupTitle.textContent = 'Daily Standup (Teams Channel)';
        } else if (format === 'mail') {
            tabMail.classList.add('active');
            mockupHeader.classList.add('mail-style');
            mockupTitle.textContent = 'To: Team Members (Email)';
        }

        updatePreview();
        saveToStorage();
    }

    // --- Template Generating Logic ---
    function generateReportText() {
        const dateStr = getFormattedDate();
        const userName = state.userName.trim() || 'ゲストBarista';
        const blockersText = state.blockers.trim() || '特になし';
        
        const hasTodayTasks = state.todayTasks.length > 0;
        const hasTomorrowTasks = state.tomorrowTasks.length > 0;

        if (state.activeFormat === 'slack') {
            // Slack Format (Markdown focus)
            const moodSec = state.showEmoji ? `*👤 メンバー:* ${userName} (${state.mood} ${state.moodLabel})` : `*👤 メンバー:* ${userName} (${state.moodLabel})`;
            const todayEmoji = state.showEmoji ? '☕' : '-';
            const tomorrowEmoji = state.showEmoji ? '🚀' : '-';
            const sharedEmoji = state.showEmoji ? '⚠️' : '-';

            const todayList = hasTodayTasks 
                ? state.todayTasks.map(t => `  ${todayEmoji} ${t}`).join('\n')
                : `  ${todayEmoji} 特になし (または入力中)`;

            const tomorrowList = hasTomorrowTasks 
                ? state.tomorrowTasks.map(t => `  ${tomorrowEmoji} ${t}`).join('\n')
                : `  ${tomorrowEmoji} 特になし (または入力中)`;

            return `*【日報・朝会】* (${dateStr})
${moodSec}

*${todayEmoji} 今日のタスク (Today's Brew)*
${todayList}

*${tomorrowEmoji} 明日の予定 (Tomorrow's Grind)*
${tomorrowList}

*${sharedEmoji} 困っていること・共有 (Blockers & Shared)*
  ${blockersText}`;

        } else if (state.activeFormat === 'teams') {
            // Teams/Chatwork Format (Standard, clean indentations)
            const moodSec = state.showEmoji ? `■ メンバー: ${userName} (${state.mood} ${state.moodLabel})` : `■ メンバー: ${userName} (${state.moodLabel})`;
            const itemBullet = '•';

            const todayList = hasTodayTasks 
                ? state.todayTasks.map(t => `  ${itemBullet} ${t}`).join('\n')
                : `  ${itemBullet} 特になし`;

            const tomorrowList = hasTomorrowTasks 
                ? state.tomorrowTasks.map(t => `  ${itemBullet} ${t}`).join('\n')
                : `  ${itemBullet} 特になし`;

            return `【日報・朝会】 ${dateStr}
${moodSec}

■ 今日のタスク (Today)
${todayList}

■ 明日の予定 (Tomorrow)
${tomorrowList}

■ 困っていること・共有事項
  ${blockersText}`;

        } else if (state.activeFormat === 'mail') {
            // Email Format (Formal greeting and subject)
            const moodSec = state.showEmoji ? `コンディション: ${state.mood} ${state.moodLabel}` : `コンディション: ${state.moodLabel}`;
            const itemBullet = '-';

            const todayList = hasTodayTasks 
                ? state.todayTasks.map(t => `  ${itemBullet} ${t}`).join('\n')
                : `  ${itemBullet} 特になし`;

            const tomorrowList = hasTomorrowTasks 
                ? state.tomorrowTasks.map(t => `  ${itemBullet} ${t}`).join('\n')
                : `  ${itemBullet} 特になし`;

            return `件名: 【日報】${dateStr} _ ${userName}

お疲れ様です。${userName}です。
本日の日報（朝会連絡）をお送りいたします。

--------------------------------------------------
■ ${moodSec}
--------------------------------------------------

【1. 本日の業務内容 (Today's Brew)】
${todayList}

【2. 明日の業務予定 (Tomorrow's Grind)】
${tomorrowList}

【3. 相談・共有事項 (Blockers & Shared)】
  ${blockersText}

--------------------------------------------------
以上です。本日も一日お疲れ様でした。`;
        }
    }

    // Update real-time preview element
    function updatePreview() {
        const text = generateReportText();
        previewOutput.textContent = text;
    }

    // --- Clipboard API ---
    function copyToClipboard() {
        const text = generateReportText();
        
        navigator.clipboard.writeText(text).then(() => {
            // Visual feedback on the main copy button
            const originalText = copyBtn.innerHTML;
            copyBtn.innerHTML = '✔ Copied! ✨';
            copyBtn.style.backgroundColor = '#1E3932'; // House Green highlight
            copyBtn.style.transform = 'scale(0.95)';
            
            // Show premium gold rewards banner
            successBanner.classList.add('visible');

            // Reset copy button styling after 2 seconds
            setTimeout(() => {
                copyBtn.innerHTML = originalText;
                copyBtn.style.backgroundColor = '';
                copyBtn.style.transform = '';
            }, 2000);

            // Hide banner after 4 seconds
            setTimeout(() => {
                successBanner.classList.remove('visible');
            }, 4000);
        }).catch(err => {
            console.error('Failed to copy: ', err);
            alert('コピーに失敗しました。手動でプレビュー枠から選択してコピーしてください。');
        });
    }

    // --- Storage & States Helpers ---
    function saveToStorage() {
        // Collect actual tasks from state arrays (which are updated in syncTasksState)
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            userName: state.userName,
            mood: state.mood,
            moodLabel: state.moodLabel,
            todayTasks: state.todayTasks,
            tomorrowTasks: state.tomorrowTasks,
            blockers: state.blockers,
            showEmoji: state.showEmoji,
            activeFormat: state.activeFormat
        }));
    }

    function loadState() {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
            try {
                const parsed = JSON.parse(stored);
                state = { ...state, ...parsed };

                // Restore inputs
                userNameInput.value = state.userName;
                cupNameDisplay.textContent = state.userName.trim() ? `For ${state.userName}` : 'For Guest';
                blockersInput.value = state.blockers;
                showEmojiCheckbox.checked = state.showEmoji;

                // Restore Mood Selector UI
                const moodOptions = moodSelector.querySelectorAll('.mood-option');
                moodOptions.forEach(opt => {
                    if (opt.dataset.mood === state.mood) {
                        opt.classList.add('active');
                    } else {
                        opt.classList.remove('active');
                    }
                });

                // Restore Tasks Row
                todayTasksContainer.innerHTML = '';
                if (state.todayTasks && state.todayTasks.length > 0) {
                    state.todayTasks.forEach(task => addTaskRow(todayTasksContainer, task, 'today'));
                } else {
                    addTaskRow(todayTasksContainer, '', 'today');
                }

                tomorrowTasksContainer.innerHTML = '';
                if (state.tomorrowTasks && state.tomorrowTasks.length > 0) {
                    state.tomorrowTasks.forEach(task => addTaskRow(tomorrowTasksContainer, task, 'tomorrow'));
                } else {
                    addTaskRow(tomorrowTasksContainer, '', 'tomorrow');
                }

                // Restore Format Tabs
                setFormat(state.activeFormat);

            } catch (e) {
                console.error("Failed to parse stored state, using defaults", e);
                setDefaultTasks();
            }
        } else {
            setDefaultTasks();
            // Default Mood active state
            moodSelector.querySelector('[data-mood="☕"]').classList.add('active');
            updatePreview();
        }
    }

    function setDefaultTasks() {
        // Create 1 initial empty input for each task list if empty
        todayTasksContainer.innerHTML = '';
        tomorrowTasksContainer.innerHTML = '';
        addTaskRow(todayTasksContainer, '', 'today');
        addTaskRow(tomorrowTasksContainer, '', 'tomorrow');
        updatePreview();
    }

    function confirmReset() {
        if (confirm('入力内容をリセットしてもよろしいですか？（名前や設定は保持されます）')) {
            resetForm(false); // Keeps Barista name
        }
    }

    // Smooth reset function
    function resetForm(resetAll = false) {
        if (resetAll) {
            state.userName = '';
            userNameInput.value = '';
            cupNameDisplay.textContent = 'For Guest';
        }
        
        state.mood = '☕';
        state.moodLabel = '通常';
        const moodOptions = moodSelector.querySelectorAll('.mood-option');
        moodOptions.forEach(opt => {
            if (opt.dataset.mood === '☕') opt.classList.add('active');
            else opt.classList.remove('active');
        });

        state.blockers = '';
        blockersInput.value = '';

        // Reset Dynamic Tasks
        setDefaultTasks();
        
        updatePreview();
        saveToStorage();
    }

    // --- Helper Functions ---
    function getFormattedDate() {
        const d = new Date();
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
        const day = weekdays[d.getDay()];
        return `${yyyy}/${mm}/${dd}(${day})`;
    }
});
