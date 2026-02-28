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
let allDepartments = [];

// Load Departments
export async function loadDepartments() {
    loadingState.classList.add('active');
    tableContainer.style.display = 'none';

    try {
        const querySnapshot = await getDocs(collection(db, 'departments'));
        allDepartments = [];
        querySnapshot.forEach((doc) => {
            allDepartments.push({ id: doc.id, ...doc.data() });
        });

        renderTable();
    } catch (error) {
        console.error("Error loading departments:", error);
        tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center; color:var(--danger);">Failed to load data</td></tr>';
    } finally {
        loadingState.classList.remove('active');
        tableContainer.style.display = 'block';
    }
}

function renderTable() {
    tableBody.innerHTML = '';
    if (allDepartments.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">No departments found</td></tr>';
        return;
    }

    allDepartments.forEach(dept => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-weight: bold;">${dept.departmentCode}</td>
            <td>${dept.departmentName}</td>
            <td>
                <button class="btn-edit" data-id="${dept.id}"><i class="fas fa-edit"></i> Edit</button>
                <button class="btn-danger btn-delete" data-id="${dept.id}"><i class="fas fa-trash"></i> Delete</button>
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
    document.getElementById('modalTitle').innerText = 'Add Department';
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
    const deptCode = document.getElementById('deptCode').value.trim().toUpperCase();
    const deptName = document.getElementById('deptName').value.trim();

    const saveBtn = document.getElementById('saveBtn');
    saveBtn.innerText = 'Saving...';
    saveBtn.disabled = true;

    try {
        if (id) {
            // Update
            const ref = doc(db, 'departments', id);
            await updateDoc(ref, { departmentCode: deptCode, departmentName: deptName });
        } else {
            // Add
            await addDoc(collection(db, 'departments'), {
                departmentCode: deptCode,
                departmentName: deptName,
                createdAt: new Date().toISOString()
            });
        }
        closeModal();
        loadDepartments();
    } catch (error) {
        console.error("Error saving departmnet: ", error);
        alert("Failed to save department.");
    } finally {
        saveBtn.innerText = 'Save Department';
        saveBtn.disabled = false;
    }
});

// Delete & Edit Listeners
tableBody.addEventListener('click', async (e) => {
    const btnEdit = e.target.closest('.btn-edit');
    const btnDel = e.target.closest('.btn-delete');

    if (btnEdit) {
        const id = btnEdit.dataset.id;
        const dept = allDepartments.find(d => d.id === id);
        if (dept) {
            document.getElementById('docId').value = dept.id;
            document.getElementById('deptCode').value = dept.departmentCode;
            document.getElementById('deptName').value = dept.departmentName;
            document.getElementById('modalTitle').innerText = 'Edit Department';
            openModal();
        }
    }

    if (btnDel) {
        const id = btnDel.dataset.id;
        if (confirm("Are you sure you want to delete this department?")) {
            try {
                await deleteDoc(doc(db, 'departments', id));
                loadDepartments();
            } catch (error) {
                console.error("Error deleting: ", error);
                alert("Failed to delete");
            }
        }
    }
});

// Init
document.addEventListener('DOMContentLoaded', loadDepartments);
