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

const deptSelect = document.getElementById('subDept');
const semSelect = document.getElementById('subSem');

let allSubjects = [];
let departmentsMap = {};
let semestersMap = {};

// Load Requirements
export async function loadDependenciesAndData() {
    loadingState.classList.add('active');
    tableContainer.style.display = 'none';

    try {
        // Fetch Departments & Semesters
        const [deptsSnap, semsSnap, subjectsSnap] = await Promise.all([
            getDocs(collection(db, 'departments')),
            getDocs(collection(db, 'semesters')),
            getDocs(collection(db, 'subjects'))
        ]);

        // Build mappings and options
        deptSelect.innerHTML = '<option value="">Select Department</option>';
        deptsSnap.forEach(d => {
            const data = d.data();
            departmentsMap[d.id] = data.departmentName;
            deptSelect.innerHTML += `<option value="${d.id}">${data.departmentName}</option>`;
        });

        semSelect.innerHTML = '<option value="">Select Semester</option>';
        const semsList = [];
        semsSnap.forEach(s => {
            const data = s.data();
            semsList.push({ id: s.id, ...data });
            semestersMap[s.id] = data.semesterName;
        });

        semsList.sort((a, b) => parseInt(a.semesterNumber) - parseInt(b.semesterNumber));
        semsList.forEach(s => {
            semSelect.innerHTML += `<option value="${s.id}">${s.semesterName}</option>`;
        });

        // Parse Subjects
        allSubjects = [];
        subjectsSnap.forEach((doc) => {
            allSubjects.push({ id: doc.id, ...doc.data() });
        });

        renderTable();

    } catch (error) {
        console.error("Error loading subjects data:", error);
        tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--danger);">Failed to load data</td></tr>';
    } finally {
        loadingState.classList.remove('active');
        tableContainer.style.display = 'block';
    }
}

function renderTable() {
    tableBody.innerHTML = '';
    if (allSubjects.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center;">No subjects found</td></tr>';
        return;
    }

    allSubjects.forEach(sub => {
        const deptName = departmentsMap[sub.departmentId] || 'Unknown';
        const semName = semestersMap[sub.semesterId] || 'Unknown';

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-weight: bold;">${sub.subjectCode}</td>
            <td>${sub.subjectName}</td>
            <td><span style="background: rgba(255,255,255,0.1); padding: 4px 8px; border-radius: 4px; font-size: 0.85rem;">${deptName}</span></td>
            <td>${semName}</td>
            <td>
                <button class="btn-edit" data-id="${sub.id}"><i class="fas fa-edit"></i> Edit</button>
                <button class="btn-danger btn-delete" data-id="${sub.id}"><i class="fas fa-trash"></i> Delete</button>
            </td>
        `;
        tableBody.appendChild(tr);
    });
}

// Modal Handlers
const openModal = () => modal.classList.add('active');
const closeModal = () => {
    modal.classList.remove('active');
    dataForm.reset();
    document.getElementById('docId').value = '';
    document.getElementById('modalTitle').innerText = 'Add Subject';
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
    const subCode = document.getElementById('subCode').value.trim().toUpperCase();
    const subName = document.getElementById('subName').value.trim();
    const deptId = document.getElementById('subDept').value;
    const semId = document.getElementById('subSem').value;

    const saveBtn = document.getElementById('saveBtn');
    saveBtn.innerText = 'Saving...';
    saveBtn.disabled = true;

    try {
        const payload = {
            subjectCode: subCode,
            subjectName: subName,
            departmentId: deptId,
            semesterId: semId,
        };

        if (id) {
            // Update
            const ref = doc(db, 'subjects', id);
            await updateDoc(ref, payload);
        } else {
            // Add
            payload.createdAt = new Date().toISOString();
            await addDoc(collection(db, 'subjects'), payload);
        }
        closeModal();
        loadDependenciesAndData();
    } catch (error) {
        console.error("Error saving subject: ", error);
        alert("Failed to save subject.");
    } finally {
        saveBtn.innerText = 'Save Subject';
        saveBtn.disabled = false;
    }
});

// Delete & Edit Listeners
tableBody.addEventListener('click', async (e) => {
    const btnEdit = e.target.closest('.btn-edit');
    const btnDel = e.target.closest('.btn-delete');

    if (btnEdit) {
        const id = btnEdit.dataset.id;
        const sub = allSubjects.find(s => s.id === id);
        if (sub) {
            document.getElementById('docId').value = sub.id;
            document.getElementById('subCode').value = sub.subjectCode;
            document.getElementById('subName').value = sub.subjectName;
            document.getElementById('subDept').value = sub.departmentId;
            document.getElementById('subSem').value = sub.semesterId;
            document.getElementById('modalTitle').innerText = 'Edit Subject';
            openModal();
        }
    }

    if (btnDel) {
        const id = btnDel.dataset.id;
        if (confirm("Are you sure you want to delete this subject?")) {
            try {
                await deleteDoc(doc(db, 'subjects', id));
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
