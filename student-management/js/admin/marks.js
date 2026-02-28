import { auth, db, getDocs, collection, addDoc, doc, updateDoc, deleteDoc, onAuthStateChanged, signOut } from '../firebase-config.js';

// Auth Guard
onAuthStateChanged(auth, async (user) => {
    if (!user) window.location.href = '../index.html';
});
document.getElementById('logoutBtn').addEventListener('click', async () => {
    await signOut(auth);
    window.location.href = '../index.html';
});

// DOM Elements
const tableBody = document.getElementById('tableBody');
const loadingState = document.getElementById('loadingState');
const tableContainer = document.getElementById('tableContainer');
const modal = document.getElementById('formModal');
const dataForm = document.getElementById('dataForm');

// Filters
const filterDept = document.getElementById('filterDept');
const filterSem = document.getElementById('filterSem');
const filterSub = document.getElementById('filterSub');

// Form Selects
const formDept = document.getElementById('formDept');
const formSem = document.getElementById('formSem');
const formSub = document.getElementById('formSub');
const formStudent = document.getElementById('formStudent');

// Data Stores
let allMarks = [];
let allSubjects = [];
let allStudents = [];
let departmentsMap = {};
let semestersMap = {};
let subjectsMap = {};
let studentsMap = {};

// Load Requirements
export async function loadDependenciesAndData() {
    loadingState.classList.add('active');
    tableContainer.style.display = 'none';

    try {
        const [deptsSnap, semsSnap, subsSnap, studentsSnap, marksSnap] = await Promise.all([
            getDocs(collection(db, 'departments')),
            getDocs(collection(db, 'semesters')),
            getDocs(collection(db, 'subjects')),
            getDocs(collection(db, 'students')),
            getDocs(collection(db, 'marks'))
        ]);

        // Build Dept Map
        filterDept.innerHTML = '<option value="">All Departments</option>';
        formDept.innerHTML = '<option value="">Select Department</option>';
        deptsSnap.forEach(d => {
            const data = d.data();
            departmentsMap[d.id] = data.departmentName;
            filterDept.innerHTML += `<option value="${d.id}">${data.departmentName}</option>`;
            formDept.innerHTML += `<option value="${d.id}">${data.departmentName}</option>`;
        });

        // Build Sem Map
        filterSem.innerHTML = '<option value="">All Semesters</option>';
        formSem.innerHTML = '<option value="">Select Semester</option>';
        const semsList = [];
        semsSnap.forEach(s => {
            const data = s.data();
            semsList.push({ id: s.id, ...data });
            semestersMap[s.id] = data.semesterName;
        });
        semsList.sort((a, b) => parseInt(a.semesterNumber) - parseInt(b.semesterNumber));
        semsList.forEach(s => {
            filterSem.innerHTML += `<option value="${s.id}">${s.semesterName}</option>`;
            formSem.innerHTML += `<option value="${s.id}">${s.semesterName}</option>`;
        });

        // Build Subjects Store
        allSubjects = [];
        filterSub.innerHTML = '<option value="">All Subjects</option>';
        subsSnap.forEach(s => {
            const data = s.data();
            allSubjects.push({ id: s.id, ...data });
            subjectsMap[s.id] = data.subjectName;
            filterSub.innerHTML += `<option value="${s.id}">${data.subjectName}</option>`;
        });

        // Build Students Store
        allStudents = [];
        studentsSnap.forEach(s => {
            const data = s.data();
            if (data.role !== 'admin') {
                allStudents.push({ id: s.id, ...data });
                studentsMap[s.id] = `${data.rollNumber} - ${data.name}`;
            }
        });

        // Parse Marks
        allMarks = [];
        marksSnap.forEach((doc) => {
            allMarks.push({ id: doc.id, ...doc.data() });
        });

        renderTable();

    } catch (error) {
        console.error("Error loading marks data:", error);
        tableBody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--danger);">Failed to load data</td></tr>';
    } finally {
        loadingState.classList.remove('active');
        tableContainer.style.display = 'block';
    }
}

function renderTable() {
    tableBody.innerHTML = '';

    const targetDept = filterDept.value;
    const targetSem = filterSem.value;
    const targetSub = filterSub.value;

    const filtered = allMarks.filter(mark => {
        const deptMatch = targetDept ? mark.departmentId === targetDept : true;
        const semMatch = targetSem ? mark.semesterId === targetSem : true;
        const subMatch = targetSub ? mark.subjectId === targetSub : true;
        return deptMatch && semMatch && subMatch;
    });

    if (filtered.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No marks records found</td></tr>';
        return;
    }

    filtered.forEach(mark => {
        const studentDesc = studentsMap[mark.studentId] || 'Unknown Student';
        const subName = subjectsMap[mark.subjectId] || 'Unknown';
        const deptName = departmentsMap[mark.departmentId] || mark.departmentId || 'Unknown';
        const semName = semestersMap[mark.semesterId] || mark.semesterId || 'Unknown';

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-weight: bold;">${studentDesc}</td>
            <td>${subName}</td>
            <td><span style="background: rgba(255,255,255,0.1); padding: 4px 8px; border-radius: 4px; font-size: 0.85rem;">${deptName}</span></td>
            <td>${semName}</td>
            <td style="color: var(--primary); font-weight: bold;">${mark.marks}</td>
            <td>
                <button class="btn-edit" data-id="${mark.id}"><i class="fas fa-edit"></i> Edit</button>
                <button class="btn-danger btn-delete" data-id="${mark.id}"><i class="fas fa-trash"></i> Delete</button>
            </td>
        `;
        tableBody.appendChild(tr);
    });
}

// Table Filters
filterDept.addEventListener('change', renderTable);
filterSem.addEventListener('change', renderTable);
filterSub.addEventListener('change', renderTable);

// --- Cascading Dropdowns for Form ---
function updateFormSubjectsAndStudents() {
    const deptId = formDept.value;
    const semId = formSem.value;

    // Reset Subjects
    formSub.innerHTML = '<option value="">Select Subject</option>';
    if (deptId && semId) {
        const filteredSubs = allSubjects.filter(sub => sub.departmentId === deptId && sub.semesterId === semId);
        filteredSubs.forEach(s => {
            formSub.innerHTML += `<option value="${s.id}">${s.subjectName}</option>`;
        });
        formSub.disabled = false;
    } else {
        formSub.disabled = true;
    }

    // Reset Students
    formStudent.innerHTML = '<option value="">Select Student</option>';
    if (deptId && semId) {
        const filteredStudents = allStudents.filter(st => st.departmentId === deptId && st.semesterId === semId);
        filteredStudents.forEach(st => {
            formStudent.innerHTML += `<option value="${st.id}">${st.rollNumber} - ${st.name}</option>`;
        });
        formStudent.disabled = false;
    } else {
        formStudent.disabled = true;
    }
}

formDept.addEventListener('change', updateFormSubjectsAndStudents);
formSem.addEventListener('change', updateFormSubjectsAndStudents);

// Modal Handlers
const openModal = () => modal.classList.add('active');
const closeModal = () => {
    modal.classList.remove('active');
    dataForm.reset();
    document.getElementById('docId').value = '';
    document.getElementById('modalTitle').innerText = 'Add Mark Entry';
    formSub.disabled = true;
    formStudent.disabled = true;
};

document.getElementById('addBtn').addEventListener('click', openModal);
document.getElementById('closeModal').addEventListener('click', closeModal);
document.getElementById('cancelBtn').addEventListener('click', closeModal);

// Save / Update
document.getElementById('saveBtn').addEventListener('click', async () => {
    if (!dataForm.checkValidity()) {
        dataForm.reportValidity();
        return;
    }

    const id = document.getElementById('docId').value;
    const marksVal = parseInt(document.getElementById('marksValue').value);

    // Grab selected relations
    const deptId = formDept.value;
    const semId = formSem.value;
    const subId = formSub.value;
    const studentId = formStudent.value;

    const saveBtn = document.getElementById('saveBtn');
    saveBtn.innerText = 'Saving...';
    saveBtn.disabled = true;

    try {
        const payload = {
            studentId,
            departmentId: deptId,
            semesterId: semId,
            subjectId: subId,
            marks: marksVal
        };

        if (id) {
            // Update
            const ref = doc(db, 'marks', id);
            await updateDoc(ref, payload);
        } else {
            // Check for duplicates
            const existing = allMarks.find(m => m.studentId === studentId && m.subjectId === subId);
            if (existing) {
                alert("A record for this student and subject already exists. Edit the existing record instead.");
                saveBtn.innerText = 'Save Record';
                saveBtn.disabled = false;
                return;
            }

            // Add
            payload.createdAt = new Date().toISOString();
            await addDoc(collection(db, 'marks'), payload);
        }
        closeModal();
        loadDependenciesAndData();
    } catch (error) {
        console.error("Error saving marks: ", error);
        alert("Failed to save record.");
    } finally {
        saveBtn.innerText = 'Save Record';
        saveBtn.disabled = false;
    }
});

// Delete & Edit Listeners
tableBody.addEventListener('click', async (e) => {
    const btnEdit = e.target.closest('.btn-edit');
    const btnDel = e.target.closest('.btn-delete');

    if (btnEdit) {
        const id = btnEdit.dataset.id;
        const mark = allMarks.find(m => m.id === id);
        if (mark) {
            document.getElementById('docId').value = mark.id;

            // Set dropdowns
            formDept.value = mark.departmentId;
            formSem.value = mark.semesterId;

            // Populate dynamic dropdowns based on dept/sem so they aren't empty
            updateFormSubjectsAndStudents();

            // Wait for DOM
            setTimeout(() => {
                formSub.value = mark.subjectId;
                formStudent.value = mark.studentId;
                document.getElementById('marksValue').value = mark.marks;

                document.getElementById('modalTitle').innerText = 'Edit Marks Record';
                openModal();
            }, 50);
        }
    }

    if (btnDel) {
        const id = btnDel.dataset.id;
        if (confirm("Are you sure you want to delete this marks record?")) {
            try {
                await deleteDoc(doc(db, 'marks', id));
                loadDependenciesAndData();
            } catch (error) {
                console.error("Error deleting: ", error);
                alert("Failed to delete");
            }
        }
    }
});

// Init
document.addEventListener('DOMContentLoaded', loadDependenciesAndData);
