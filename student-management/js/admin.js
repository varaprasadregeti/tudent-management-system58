import { auth, db, onAuthStateChanged, signOut, collection, getDocs, doc, setDoc, getDoc, updateDoc } from './firebase-config.js';
import { getSubjects } from './syllabus.js';

console.error("ADMIN.JS LOADED AND RUNNING");
window.onerror = function (msg, url, lineNo, columnNo, error) {
    alert("CRASH: " + msg + " at " + lineNo + ":" + columnNo);
    return false;
};

let allStudents = [];

// Protection & Init
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = 'index.html';
        return;
    }

    const userDoc = await getDoc(doc(db, "students", user.uid));
    if (userDoc.exists()) {
        const userData = userDoc.data();
        if (userData.role !== 'admin' || userData.deleted === true || userData.isActive === false) {
            window.location.href = 'index.html';
            return;
        }
        document.getElementById('adminName').textContent = `Admin: ${userData.name}`;
        loadStudents();
    } else {
        window.location.href = 'index.html';
    }
});

document.getElementById('logoutBtn').addEventListener('click', () => {
    signOut(auth).then(() => {
        window.location.href = 'index.html';
    });
});

async function loadStudents() {
    const tbody = document.getElementById('studentTableBody');
    try {
        const [deptsSnap, querySnapshot] = await Promise.all([
            getDocs(collection(db, "departments")),
            getDocs(collection(db, "students"))
        ]);

        const deptsMap = {};
        deptsSnap.forEach(d => {
            deptsMap[d.id] = d.data().departmentName;
        });

        allStudents = [];

        querySnapshot.forEach((doc) => {
            const data = doc.data();
            // Don't show students in Admin dashboard if they are 'soft deleted'
            // Keep admins out of the table OR include them if requirement dictates (will only show students/admins that aren't deleted)
            if (data.deleted !== true) {
                // Attach resolved department name for UI and syllabus.js compatibility
                data.department = deptsMap[data.departmentId] || data.department;
                allStudents.push({ id: doc.id, ...data });
            }
        });

        calculateStats();
        renderTable();
    } catch (error) {
        console.error("Error loading students:", error);
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; color: red;">Error loading data</td></tr>';
    }
}

function calculateStats(departmentFilter = '') {
    let totalStudents = allStudents.length;
    let sumPercentages = 0;
    let max = 0;
    let min = 99999;
    let evaluatedStudents = 0;

    allStudents.forEach(s => {
        if (departmentFilter && s.department !== departmentFilter) return;

        let grandTotal = 0;
        let maxPossibleGrandTotal = 0;

        if (s.semesters) {
            for (let i = 1; i <= 5; i++) {
                const semKey = `sem${i}`;
                const semesterSubjects = getSubjects(s.department, semKey);
                maxPossibleGrandTotal += (semesterSubjects.length * 100);

                const m = s.semesters[semKey] || {};
                semesterSubjects.forEach(sub => {
                    grandTotal += parseInt(m[sub]) || 0;

                    // Adjust max marks dynamically if specific subjects
                    if (['IG MDC', 'TG Skills'].includes(sub) || ['IG', 'TG Skills'].includes(sub)) {
                        maxPossibleGrandTotal -= 50; // out of 50 not 100
                    }
                    if (sub.includes('M9') || sub.includes('M10') || sub.includes('M11') || sub.includes('Minor')) {
                        const practicalDepts = ['B.Sc. - Fisheries', 'B.Sc. - CAQ', 'B.Sc. - CHEMISTRY', 'B.Sc. - ELECTRONICS', 'B.Sc. - Computer Science', 'B.Sc. - Zoology'];
                        if (practicalDepts.includes(s.department)) {
                            maxPossibleGrandTotal += 50; // out of 150 not 100 (50 practical)
                        }
                    }
                });
            }
        } else if (s.marks) {
            // Legacy fallback
            maxPossibleGrandTotal = 300;
            grandTotal += (parseInt(s.marks.maths) || 0) + (parseInt(s.marks.physics) || 0) + (parseInt(s.marks.chemistry) || 0);
        }

        if (maxPossibleGrandTotal > 0) {
            if (grandTotal > max) max = grandTotal;
            if (grandTotal < min) min = grandTotal;
            sumPercentages += (grandTotal / maxPossibleGrandTotal) * 100;
            evaluatedStudents++;
        }
    });

    if (evaluatedStudents === 0) {
        min = 0;
    }

    const avgPerf = evaluatedStudents > 0 ? (sumPercentages / evaluatedStudents).toFixed(2) : 0;

    document.getElementById('totalStudents').textContent = totalStudents;
    document.getElementById('avgPerformance').textContent = `${avgPerf}%`;
    document.getElementById('highestMarks').textContent = max;
    document.getElementById('lowestMarks').textContent = min;
}

// Search & Filter Functionality
document.getElementById('searchInput').addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    const dept = document.getElementById('departmentFilter').value;
    renderTable(term, dept);
});

document.getElementById('departmentFilter').addEventListener('change', (e) => {
    const dept = e.target.value;
    const term = document.getElementById('searchInput').value.toLowerCase();

    // Recalculate stats for the selected department
    calculateStats(dept);
    renderTable(term, dept);
});

function renderTable(searchTerm = '', departmentFilter = '') {
    const tbody = document.getElementById('studentTableBody');
    tbody.innerHTML = '';

    // Filter
    const filtered = allStudents.filter(s => {
        const nameMatch = (s.name || '').toLowerCase().includes(searchTerm);
        const rollMatch = (s.rollNumber || '').toLowerCase().includes(searchTerm);
        const deptMatch = departmentFilter ? s.department === departmentFilter : true;
        return (nameMatch || rollMatch) && deptMatch;
    });

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center;">No students found</td></tr>';
        return;
    }

    filtered.forEach(student => {
        let grandTotal = 0;
        let maxPossible = 0;

        if (student.semesters) {
            for (let i = 1; i <= 5; i++) {
                const semKey = `sem${i}`;
                const subjects = getSubjects(student.department, semKey);
                maxPossible += (subjects.length * 100);

                const m = student.semesters[semKey] || {};
                subjects.forEach(sub => {
                    grandTotal += parseInt(m[sub]) || 0;

                    if (['IG MDC', 'TG Skills'].includes(sub) || ['IG', 'TG Skills'].includes(sub)) {
                        maxPossible -= 50;
                    }
                    if (sub.includes('M9') || sub.includes('M10') || sub.includes('M11') || sub.includes('Minor')) {
                        const practicalDepts = ['B.Sc. - Fisheries', 'B.Sc. - CAQ', 'B.Sc. - CHEMISTRY', 'B.Sc. - ELECTRONICS', 'B.Sc. - Computer Science', 'B.Sc. - Zoology'];
                        if (practicalDepts.includes(student.department)) {
                            maxPossible += 50;
                        }
                    }
                });
            }
        } else if (student.marks) {
            maxPossible = 300;
            grandTotal += (parseInt(student.marks.maths) || 0) + (parseInt(student.marks.physics) || 0) + (parseInt(student.marks.chemistry) || 0);
        }

        // Default isActive to true if undefined
        const isActive = student.isActive !== false;
        const statusHtml = isActive
            ? '<span class="status-pill status-active">Active</span>'
            : '<span class="status-pill status-inactive">Inactive</span>';

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${student.rollNumber || 'N/A'}</td>
            <td>${student.name} <br><small style="color:var(--text-secondary)">${student.role}</small></td>
            <td>${student.department || 'N/A'}</td>
            <td style="font-weight: bold; color: #818cf8;">${grandTotal} <span style="font-size: 0.8rem; font-weight: normal; color: var(--text-secondary)">/ ${maxPossible}</span></td>
            <td>${statusHtml}</td>
            <td>
                <div class="action-buttons">
                    <button class="btn-action action-view" data-id="${student.id}">View</button>
                    <button class="btn-action action-marks" data-id="${student.id}">Marks</button>
                    ${student.id !== auth.currentUser.uid ? `
                        <button class="btn-action warning action-deactivate" data-id="${student.id}">${isActive ? 'Deactivate' : 'Activate'}</button>
                        <button class="btn-action warning action-role" data-id="${student.id}">Role</button>
                        <button class="btn-action danger action-delete" data-id="${student.id}">Delete</button>
                    ` : ''}
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// Event Delegation for Table Buttons
document.getElementById('studentTableBody').addEventListener('click', (e) => {
    console.log("Table body clicked, target:", e.target);
    const btn = e.target.closest('.btn-action');
    if (!btn) {
        console.log("No btn-action found");
        return;
    }

    const studentId = btn.getAttribute('data-id');
    console.log("Button clicked, studentId:", studentId, "classes:", btn.className);
    if (!studentId) return;

    if (btn.classList.contains('action-view')) {
        console.log("Calling openViewDetails");
        openViewDetails(studentId);
    } else if (btn.classList.contains('action-marks')) {
        openMarksModal(studentId);
    } else if (btn.classList.contains('action-deactivate')) {
        toggleUserActive(studentId);
    } else if (btn.classList.contains('action-role')) {
        openUserRoleModal(studentId);
    } else if (btn.classList.contains('action-delete')) {
        deleteUserConfirm(studentId);
    }
});

// --- Modals & Actions ---

// 1. Edit Marks Modal
const editModal = document.getElementById('editModal');
const editForm = document.getElementById('editMarksForm');
const editSemesterSelect = document.getElementById('editSemesterSelect');
const dynamicContainer = document.getElementById('dynamicSubjectsContainer');

function openMarksModal(studentId) {
    const student = allStudents.find(s => s.id === studentId);
    if (!student) return;

    // Ensure student has semesters initialized
    if (!student.semesters) {
        student.semesters = {
            sem1: {}, sem2: {}, sem3: {}, sem4: {}, sem5: {}
        };
    }

    document.getElementById('editStudentId').value = student.id;
    document.getElementById('editStudentName').textContent = `Editing marks for ${student.name} (${student.rollNumber || 'N/A'})`;

    // Trigger the select change manually to load default sem1 bounds
    editSemesterSelect.value = 'sem1';
    editSemesterSelect.dispatchEvent(new Event('change'));

    editModal.classList.add('active');
}

editSemesterSelect.addEventListener('change', (e) => {
    const studentId = document.getElementById('editStudentId').value;
    const student = allStudents.find(s => s.id === studentId);
    if (!student || !student.semesters) return;

    const semKey = e.target.value;
    const subjects = getSubjects(student.department, semKey);
    const marks = student.semesters[semKey] || {};

    // Build dynamic HTML
    dynamicContainer.innerHTML = '';
    subjects.forEach(sub => {
        const val = marks[sub] || 0;
        dynamicContainer.innerHTML += `
            <div class="form-group">
                <label>${sub}</label>
                <input type="number" name="dynamicMarkInput" data-subject="${sub}" class="form-control" value="${val}" min="0" max="100" required>
            </div>
        `;
    });
});

document.getElementById('closeModal').addEventListener('click', () => editModal.classList.remove('active'));

editForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = editForm.querySelector('button[type="submit"]');
    submitBtn.textContent = 'Saving...';
    submitBtn.disabled = true;

    const studentId = document.getElementById('editStudentId').value;
    const semKey = editSemesterSelect.value;

    // Gather dynamic inputs
    const inputs = dynamicContainer.querySelectorAll('input[name="dynamicMarkInput"]');
    let updatedMarks = {};
    inputs.forEach(input => {
        const sub = input.getAttribute('data-subject');
        updatedMarks[sub] = parseInt(input.value) || 0;
    });

    try {
        const updatePath = `semesters.${semKey}`;
        await updateDoc(doc(db, "students", studentId), {
            [updatePath]: updatedMarks
        });
        await loadStudents(); // Reload to update stats and table

        // Show success briefly
        submitBtn.textContent = 'Saved!';
        setTimeout(() => editModal.classList.remove('active'), 500);
    } catch (error) {
        console.error("Error updating marks:", error);
        alert("Failed to update marks");
    } finally {
        setTimeout(() => {
            submitBtn.textContent = 'Save Marks';
            submitBtn.disabled = false;
        }, 500);
    }
});

// 2. View Details Modal
const viewModal = document.getElementById('viewModal');
function openViewDetails(studentId) {
    const student = allStudents.find(s => s.id === studentId);
    if (!student) return;

    let grandTotal = 0;
    let semesterHtml = '';

    if (student.semesters) {
        for (let i = 1; i <= 5; i++) {
            const semKey = `sem${i}`;
            const subjects = getSubjects(student.department, semKey);
            const m = student.semesters[semKey] || {};

            let semTotal = 0;
            let semMax = subjects.length * 100;

            let subjectHtml = '';
            subjects.forEach(sub => {
                const mark = parseInt(m[sub]) || 0;
                semTotal += mark;
                subjectHtml += `<span>${sub}: ${mark}/100</span>`;
            });

            grandTotal += semTotal;

            semesterHtml += `
                <div style="margin-top: 1rem; padding: 1rem; border: 1px solid var(--surface-border); border-radius: 8px;">
                    <h4 style="margin-bottom: 0.5rem; color: #c084fc;">Semester ${i}</h4>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; font-size: 0.9rem;">
                        ${subjectHtml}
                        <span style="font-weight: bold; grid-column: 1 / -1; margin-top: 8px; border-top: 1px solid var(--surface-border); padding-top: 8px;">Total: ${semTotal}/${semMax}</span>
                    </div>
                </div>
            `;
        }
    } else {
        semesterHtml = '<p style="color:var(--error);">Legacy user. Semesters not configured. Please update marks to migrate.</p>';
    }

    let maxPossibleFinal = 0;
    if (student.semesters) {
        for (let i = 1; i <= 5; i++) {
            const semKey = `sem${i}`;
            const subjects = getSubjects(student.department, semKey);
            maxPossibleFinal += (subjects.length * 100);
        }
    } else {
        maxPossibleFinal = 300;
    }

    const avg = maxPossibleFinal > 0 ? ((grandTotal / maxPossibleFinal) * 100).toFixed(2) : 0;

    const content = `
        <div style="margin-bottom: 1rem;">
            <p><strong>Name:</strong> ${student.name}</p>
            <p><strong>Email:</strong> ${student.email}</p>
            <p><strong>Roll Number:</strong> ${student.rollNumber || 'N/A'}</p>
            <p><strong>Department:</strong> ${student.department || 'N/A'}</p>
            <p><strong>Role:</strong> ${student.role.toUpperCase()}</p>
        </div>
        
        <h3 style="margin-top: 1.5rem; border-bottom: 1px solid var(--surface-border); padding-bottom: 0.5rem;">Academic Record</h3>
        ${semesterHtml}
        
        <div style="background: rgba(129, 140, 248, 0.1); padding: 1.5rem; border-radius: 8px; margin-top: 1.5rem; text-align: center;">
            <p style="margin: 0; font-size: 1.4rem; color: var(--text-primary);">Grand Total</p>
            <p style="margin: 0; font-size: 2rem; color: #818cf8; font-weight: bold;">${grandTotal} <span style="font-size: 1rem; color: var(--text-secondary);">/ ${maxPossibleFinal}</span></p>
            <p style="margin: 0.5rem 0 0 0; font-size: 1.1rem; color: var(--success);">${avg}% Average</p>
        </div>
    `;

    document.getElementById('viewStudentContent').innerHTML = content;
    viewModal.classList.add('active');
};
document.getElementById('closeViewModal').addEventListener('click', () => viewModal.classList.remove('active'));

// 3. Role Modal
const roleModal = document.getElementById('roleModal');
const roleForm = document.getElementById('roleForm');

function openUserRoleModal(studentId) {
    const student = allStudents.find(s => s.id === studentId);
    if (!student) return;
    document.getElementById('roleStudentId').value = student.id;
    document.getElementById('roleStudentName').textContent = `Manage role for ${student.name}`;
    document.getElementById('roleSelect').value = student.role;
    roleModal.classList.add('active');
}

document.getElementById('closeRoleModal').addEventListener('click', () => roleModal.classList.remove('active'));

roleForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const studentId = document.getElementById('roleStudentId').value;
    const newRole = document.getElementById('roleSelect').value;
    const submitBtn = roleForm.querySelector('button[type="submit"]');

    submitBtn.textContent = 'Updating...'; submitBtn.disabled = true;
    try {
        await updateDoc(doc(db, "students", studentId), { role: newRole });
        await loadStudents();
        roleModal.classList.remove('active');
    } catch (err) {
        alert("Failed to update role");
    } finally {
        submitBtn.textContent = 'Update Role'; submitBtn.disabled = false;
    }
});

// 4. Toggle Active Status
function toggleUserActive(studentId) {
    const student = allStudents.find(s => s.id === studentId);
    if (!student) return;
    const currentStatus = student.isActive !== false; // true if active
    if (!confirm(`Are you sure you want to ${currentStatus ? 'Deactivate' : 'Activate'} ${student.name}?`)) return;

    try {
        updateDoc(doc(db, "students", studentId), { isActive: !currentStatus }).then(() => {
            loadStudents();
        });
    } catch (err) {
        alert("Failed to update student status.");
    }
}

// 5. Delete (Soft Delete)
function deleteUserConfirm(studentId) {
    const student = allStudents.find(s => s.id === studentId);
    if (!student) return;
    if (!confirm(`WARNING: Are you sure you want to permanently remove ${student.name} from the system?`)) return;

    try {
        updateDoc(doc(db, "students", studentId), { deleted: true }).then(() => {
            loadStudents();
        });
    } catch (err) {
        alert("Failed to delete student.");
    }
}
