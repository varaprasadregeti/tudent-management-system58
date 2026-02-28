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

const searchInput = document.getElementById('searchInput');
const filterDept = document.getElementById('filterDept');
const filterSem = document.getElementById('filterSem');

const departmentIdSelect = document.getElementById('departmentId');
const semesterIdSelect = document.getElementById('semesterId');

let allStudents = [];
let departmentsMap = {};
let semestersMap = {};

// Load Requirements
export async function loadDependenciesAndData() {
    loadingState.classList.add('active');
    tableContainer.style.display = 'none';

    try {
        // Fetch Departments & Semesters
        const [deptsSnap, semsSnap, studentsSnap] = await Promise.all([
            getDocs(collection(db, 'departments')),
            getDocs(collection(db, 'semesters')),
            getDocs(collection(db, 'students'))
        ]);

        // Mappings for table view and build Dropdowns
        departmentIdSelect.innerHTML = '<option value="">Select Department</option>';
        filterDept.innerHTML = '<option value="">All Departments</option>';

        deptsSnap.forEach(d => {
            const data = d.data();
            departmentsMap[d.id] = data.departmentName;
            departmentIdSelect.innerHTML += `<option value="${d.id}">${data.departmentName}</option>`;
            filterDept.innerHTML += `<option value="${d.id}">${data.departmentName}</option>`;
        });

        semesterIdSelect.innerHTML = '<option value="">Select Semester</option>';
        filterSem.innerHTML = '<option value="">All Semesters</option>';

        const semsList = [];
        semsSnap.forEach(s => {
            const data = s.data();
            semsList.push({ id: s.id, ...data });
            semestersMap[s.id] = data.semesterName;
        });

        semsList.sort((a, b) => parseInt(a.semesterNumber) - parseInt(b.semesterNumber));
        semsList.forEach(s => {
            semesterIdSelect.innerHTML += `<option value="${s.id}">${s.semesterName}</option>`;
            filterSem.innerHTML += `<option value="${s.id}">${s.semesterName}</option>`;
        });

        // Parse Students
        allStudents = [];
        studentsSnap.forEach((doc) => {
            allStudents.push({ id: doc.id, ...doc.data() });
        });

        renderTable();

    } catch (error) {
        console.error("Error loading student data:", error);
        tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--danger);">Failed to load data</td></tr>';
    } finally {
        loadingState.classList.remove('active');
        tableContainer.style.display = 'block';
    }
}

function renderTable() {
    tableBody.innerHTML = '';

    const searchTerm = searchInput.value.toLowerCase();
    const deptFilter = filterDept.value;
    const semFilter = filterSem.value;

    const filtered = allStudents.filter(student => {
        const nameMatch = (student.name || '').toLowerCase().includes(searchTerm);
        const rollMatch = (student.rollNumber || '').toLowerCase().includes(searchTerm);
        const deptMatch = deptFilter ? student.departmentId === deptFilter : true;
        const semMatch = semFilter ? student.semesterId === semFilter : true;

        // Exclude system admin from student tables
        const isNotAdmin = student.role !== 'admin';

        return (nameMatch || rollMatch) && deptMatch && semMatch && isNotAdmin;
    });

    if (filtered.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center;">No students found</td></tr>';
        return;
    }

    filtered.forEach(student => {
        // Fallback to literal department if it's legacy data, otherwise mapping
        const deptName = departmentsMap[student.departmentId] || student.departmentId || student.department || 'Unknown';
        const semName = semestersMap[student.semesterId] || student.semesterId || 'Unknown';

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-weight: bold;">${student.rollNumber || 'N/A'}</td>
            <td>
                <div>${student.name || 'N/A'}</div>
                <div style="font-size: 0.8rem; color: var(--text-secondary)">${student.email || ''}</div>
                <div style="font-size: 0.8rem; color: var(--text-secondary)">${student.phone || ''}</div>
            </td>
            <td><span style="background: rgba(255,255,255,0.1); padding: 4px 8px; border-radius: 4px; font-size: 0.85rem;">${deptName}</span></td>
            <td>${semName}</td>
            <td>
                <button class="btn-edit" data-id="${student.id}"><i class="fas fa-edit"></i> Edit</button>
                <button class="btn-danger btn-delete" data-id="${student.id}"><i class="fas fa-trash"></i> Delete</button>
            </td>
        `;
        tableBody.appendChild(tr);
    });
}

// Event Listeners for filters
searchInput.addEventListener('input', renderTable);
filterDept.addEventListener('change', renderTable);
filterSem.addEventListener('change', renderTable);

// Modal Handlers
const openModal = () => modal.classList.add('active');
const closeModal = () => {
    modal.classList.remove('active');
    dataForm.reset();
    document.getElementById('docId').value = '';
    document.getElementById('modalTitle').innerText = 'Add Student';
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
    const rollNumber = document.getElementById('rollNumber').value.trim();
    const name = document.getElementById('fullName').value.trim();
    const email = document.getElementById('email').value.trim();
    const phone = document.getElementById('phone').value.trim();
    const deptId = document.getElementById('departmentId').value;
    const semId = document.getElementById('semesterId').value;

    const saveBtn = document.getElementById('saveBtn');
    saveBtn.innerText = 'Saving...';
    saveBtn.disabled = true;

    try {
        const payload = {
            rollNumber,
            name,
            email,
            phone,
            departmentId: deptId,
            semesterId: semId,
            role: 'student'
        };

        if (id) {
            // Update
            const ref = doc(db, 'students', id);
            await updateDoc(ref, payload);
        } else {
            // Add
            payload.createdAt = new Date().toISOString();
            payload.isActive = true;
            await addDoc(collection(db, 'students'), payload);
        }
        closeModal();
        loadDependenciesAndData();
    } catch (error) {
        console.error("Error saving student: ", error);
        alert("Failed to save student.");
    } finally {
        saveBtn.innerText = 'Save Student';
        saveBtn.disabled = false;
    }
});

// Delete & Edit Listeners
tableBody.addEventListener('click', async (e) => {
    const btnEdit = e.target.closest('.btn-edit');
    const btnDel = e.target.closest('.btn-delete');

    if (btnEdit) {
        const id = btnEdit.dataset.id;
        const student = allStudents.find(s => s.id === id);
        if (student) {
            document.getElementById('docId').value = student.id;
            document.getElementById('rollNumber').value = student.rollNumber || '';
            document.getElementById('fullName').value = student.name || '';
            document.getElementById('email').value = student.email || '';
            document.getElementById('phone').value = student.phone || '';
            const deptSelect = document.getElementById('departmentId');
            const semSelect = document.getElementById('semesterId');

            const studentDept = student.departmentId || student.department || '';
            if (studentDept && !Array.from(deptSelect.options).some(opt => opt.value === studentDept)) {
                deptSelect.innerHTML += `<option value="${studentDept}">${studentDept} (Custom)</option>`;
            }
            deptSelect.value = studentDept;

            const studentSem = student.semesterId || '';
            if (studentSem && !Array.from(semSelect.options).some(opt => opt.value === studentSem)) {
                semSelect.innerHTML += `<option value="${studentSem}">${studentSem} (Custom)</option>`;
            }
            semSelect.value = studentSem;

            document.getElementById('modalTitle').innerText = 'Edit Student';
            openModal();
        }
    }

    if (btnDel) {
        const id = btnDel.dataset.id;
        if (confirm("Are you sure you want to delete this student completely?")) {
            try {
                await deleteDoc(doc(db, 'students', id));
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
