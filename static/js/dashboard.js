document.addEventListener('DOMContentLoaded', function() {
    // --- Elements ---
    const btnNewExam = document.getElementById('btn-new-exam');
    const entryBox = document.getElementById('exam-entry-box');
    const btnAddSubject = document.getElementById('btn-add-subject');
    const btnSave = document.getElementById('btn-save-exam');
    const btnCancel = document.getElementById('btn-cancel-exam');
    const subjectsContainer = document.getElementById('subjects-container');
    
    // NEW: User Menu Elements
    const userToggleBtn = document.getElementById('user-menu-toggle');
    const userDropdown = document.getElementById('user-dropdown');

    // --- 0. User Menu Logic ---
    if(userToggleBtn && userDropdown) {
        userToggleBtn.addEventListener('click', (e) => {
            e.stopPropagation(); // Prevent closing immediately
            userDropdown.classList.toggle('active');
        });

        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            if (!userDropdown.contains(e.target) && !userToggleBtn.contains(e.target)) {
                userDropdown.classList.remove('active');
            }
        });
    }

    // --- 1. Initialize Visualizations ---
    const userIdentity = document.getElementById('user-identity');
    const username = userIdentity ? userIdentity.dataset.username : null;

    if (username) {
        fetch(`/api/history/${encodeURIComponent(username)}`)
            .then(response => response.json())
            .then(history => {
                if (history && history.length > 0) {
                    initializeCharts(history);
                }
            })
            .catch(error => console.error('Error fetching history:', error));
    }

    // --- 2. Event Listeners ---
    if(btnNewExam) {
        btnNewExam.addEventListener('click', () => {
            entryBox.classList.remove('hidden');
            btnNewExam.classList.add('hidden');
        });
    }

    if(btnCancel) {
        btnCancel.addEventListener('click', resetForm);
    }

    if(btnAddSubject) {
        btnAddSubject.addEventListener('click', createSubjectBlock);
    }

    if(btnSave) {
        btnSave.addEventListener('click', saveExamData);
    }
});

// --- Tab Switching Logic ---
window.switchTab = function(tabName) {
    document.querySelectorAll('.chart-tab').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.chart-tab').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));

    document.getElementById('tab-' + tabName).classList.remove('hidden');
    document.getElementById('tab-' + tabName).classList.add('active');
    
    const btn = document.querySelector(`button[onclick="switchTab('${tabName}')"]`);
    if(btn) btn.classList.add('active');
};

// --- Form Logic ---
function createSubjectBlock() {
    const id = Date.now();
    const div = document.createElement('div');
    div.className = 'subject-block';
    div.innerHTML = `
        <div class="subject-header">
            <input type="text" class="subj-name" placeholder="Subject (e.g. Math)">
            <input type="number" class="subj-marks" placeholder="Obtained">
            <span class="divider">/</span>
            <input type="number" class="subj-total" placeholder="Total">
            <button class="btn-remove-subj">×</button>
        </div>
        <div class="subtopics-container" id="sub-${id}"></div>
        <button class="btn-add-subtopic" data-target="${id}">+ Add Weakness</button>
    `;
    
    div.querySelector('.btn-remove-subj').addEventListener('click', () => div.remove());
    div.querySelector('.btn-add-subtopic').addEventListener('click', () => createSubtopicInput(id));
    document.getElementById('subjects-container').appendChild(div);
}

function createSubtopicInput(parentId) {
    const container = document.getElementById(`sub-${parentId}`);
    const div = document.createElement('div');
    div.className = 'subtopic-row';
    div.innerHTML = `
        <span class="arrow">↳</span>
        <input type="text" class="topic-name" placeholder="Weak Topic">
        <input type="number" class="topic-error" placeholder="Marks Lost">
        <button class="btn-remove-topic">×</button>
    `;
    div.querySelector('.btn-remove-topic').addEventListener('click', () => div.remove());
    container.appendChild(div);
}

function saveExamData() {
    const examName = document.getElementById('new-exam-name').value;
    const month = document.getElementById('exam-month').value;
    const year = document.getElementById('exam-year').value;

    if(!examName || !month || !year) {
        alert("Please fill in Exam Name, Month, and Year.");
        return;
    }

    const subjectBlocks = document.querySelectorAll('.subject-block');
    if(subjectBlocks.length === 0) { alert("Add at least one subject."); return; }

    const examData = {
        examName: examName,
        month: month,
        year: year,
        subjects: []
    };

    subjectBlocks.forEach(block => {
        const name = block.querySelector('.subj-name').value;
        const obt = block.querySelector('.subj-marks').value;
        const tot = block.querySelector('.subj-total').value;

        if(name && obt && tot) {
            const subtopics = [];
            block.querySelectorAll('.subtopic-row').forEach(row => {
                subtopics.push({
                    name: row.querySelector('.topic-name').value,
                    errorMarks: row.querySelector('.topic-error').value
                });
            });
            examData.subjects.push({
                subjectName: name,
                marksObtained: obt,
                totalMarks: tot,
                subtopics: subtopics
            });
        }
    });

    const username = document.getElementById('user-identity').dataset.username;
    fetch('/save_exam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username, examData: examData })
    })
    .then(r => r.json())
    .then(d => {
        if(d.status === 'success') {
            window.location.reload();
        } else {
            alert("Error saving.");
        }
    });
}

function resetForm() {
    document.getElementById('exam-entry-box').classList.add('hidden');
    document.getElementById('btn-new-exam').classList.remove('hidden');
}

// --- Chart Logic ---
function initializeCharts(history) {
    const subjectStats = {}; 
    const examTrends = [];   

    history.forEach(exam => {
        let examTotalObt = 0;
        let examTotalMax = 0;

        exam.subjects.forEach(sub => {
            const name = sub.subjectName;
            const obt = parseFloat(sub.marksObtained);
            const max = parseFloat(sub.totalMarks);

            if(!subjectStats[name]) subjectStats[name] = { totalObt: 0, totalMax: 0, count: 0 };
            subjectStats[name].totalObt += obt;
            subjectStats[name].totalMax += max;
            subjectStats[name].count += 1;

            examTotalObt += obt;
            examTotalMax += max;
        });

        const percent = examTotalMax > 0 ? (examTotalObt / examTotalMax) * 100 : 0;
        examTrends.push({
            label: `${exam.month} ${exam.year}`,
            percent: percent,
            examName: exam.examName
        });
    });

    // 1. Radar
    const ctxRadar = document.getElementById('radarChart').getContext('2d');
    const subjects = Object.keys(subjectStats);
    const avgScores = subjects.map(s => (subjectStats[s].totalObt / subjectStats[s].totalMax) * 100);

    new Chart(ctxRadar, {
        type: 'radar',
        data: {
            labels: subjects,
            datasets: [{
                label: 'Subject Proficiency (%)',
                data: avgScores,
                backgroundColor: 'rgba(39, 174, 96, 0.2)',
                borderColor: '#27ae60',
                pointBackgroundColor: '#fff',
                pointBorderColor: '#27ae60'
            }]
        },
        options: { scales: { r: { beginAtZero: true, max: 100 } } }
    });

    // 2. Bar
    const ctxBar = document.getElementById('barChart').getContext('2d');
    new Chart(ctxBar, {
        type: 'bar',
        data: {
            labels: subjects,
            datasets: [{
                label: 'Average Score (%)',
                data: avgScores,
                backgroundColor: '#3498db',
                borderRadius: 5
            }]
        },
        options: { scales: { y: { beginAtZero: true, max: 100 } } }
    });

    // 3. Line
    const ctxLine = document.getElementById('lineChart').getContext('2d');
    new Chart(ctxLine, {
        type: 'line',
        data: {
            labels: examTrends.map(e => e.label),
            datasets: [{
                label: 'Overall Performance (%)',
                data: examTrends.map(e => e.percent),
                borderColor: '#8e44ad',
                backgroundColor: 'rgba(142, 68, 173, 0.2)',
                fill: true,
                tension: 0.4
            }]
        },
        options: { scales: { y: { beginAtZero: true, max: 100 } } }
    });
}