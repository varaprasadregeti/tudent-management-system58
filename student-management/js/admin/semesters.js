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
let allSemesters = [];

// Load Semesters
export async function loadSemesters() {
    loadingState.classList.add('active');
    tableContainer.style.display = 'none';

    try {
        const querySnapshot = await getDocs(collection(db, 'semesters'));
        allSemesters = [];
        querySnapshot.forEach((doc) => {
            allSemesters.push({ id: doc.id, ...doc.data() });
        });

        // Sort by semester number
        allSemesters.sort((a, b) => parseInt(a.semesterNumber) - parseInt(b.semesterNumber));

        renderTable();
    } catch (error) {
        console.error("Error loading semesters:", error);
        tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center; color:var(--danger);">Failed to load data</td></tr>';
    } finally {
        loadingState.classList.remove('active');
        tableContainer.style.display = 'block';
    }
}

function renderTable() {
    tableBody.innerHTML = '';
    if (allSemesters.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">No semesters found</td></tr>';
        return;
    }

    allSemesters.forEach(sem => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-weight: bold;">${sem.semesterNumber}</td>
            <td>${sem.semesterName}</td>
            <td>
                <button class="btn-edit" data-id="${sem.id}"><i class="fas fa-edit"></i> Edit</button>
                <button class="btn-danger btn-delete" data-id="${sem.id}"><i class="fas fa-trash"></i> Delete</button>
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
    document.getElementById('modalTitle').innerText = 'Add Semester';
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
    const semNumber = document.getElementById('semNumber').value;
    const semName = document.getElementById('semName').value.trim();

    const saveBtn = document.getElementById('saveBtn');
    saveBtn.innerText = 'Saving...';
    saveBtn.disabled = true;

    try {
        if (id) {
            // Update
            const ref = doc(db, 'semesters', id);
            await updateDoc(ref, { semesterNumber: semNumber, semesterName: semName });
        } else {
            // Add
            await addDoc(collection(db, 'semesters'), {
                semesterNumber: semNumber,
                semesterName: semName,
                createdAt: new Date().toISOString()
            });
        }
        closeModal();
        loadSemesters();
    } catch (error) {
        console.error("Error saving semester: ", error);
        alert("Failed to save semester.");
    } finally {
        saveBtn.innerText = 'Save Semester';
        saveBtn.disabled = false;
    }
});

// Delete & Edit Listeners
tableBody.addEventListener('click', async (e) => {
    const btnEdit = e.target.closest('.btn-edit');
    const btnDel = e.target.closest('.btn-delete');

    if (btnEdit) {
        const id = btnEdit.dataset.id;
        const sem = allSemesters.find(s => s.id === id);
        if (sem) {
            document.getElementById('docId').value = sem.id;
            document.getElementById('semNumber').value = sem.semesterNumber;
            document.getElementById('semName').value = sem.semesterName;
            document.getElementById('modalTitle').innerText = 'Edit Semester';
            openModal();
        }
    }

    if (btnDel) {
        const id = btnDel.dataset.id;
        if (confirm("Are you sure you want to delete this semester?")) {
            try {
                await deleteDoc(doc(db, 'semesters', id));
                loadSemesters();
            } catch (error) {
                console.error("Error deleting: ", error);
                alert("Failed to delete");
            }
        }
    }
});

// Init
document.addEventListener('DOMContentLoaded', loadSemesters);
