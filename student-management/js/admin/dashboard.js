import { auth, db, getDocs, collection, onAuthStateChanged, signOut } from '../firebase-config.js';

// Auth State Observer to protect the admin routes
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = '../index.html';
    }
});

// Logout functionality
document.getElementById('logoutBtn').addEventListener('click', async () => {
    try {
        await signOut(auth);
        window.location.href = '../index.html';
    } catch (error) {
        console.error("Error signing out: ", error);
        alert("Failed to sign out.");
    }
});

// Load Dashboard Statistics
async function loadStatistics() {
    const loading = document.getElementById('loadingState');
    const grid = document.getElementById('statsGrid');

    loading.classList.add('active');
    grid.style.display = 'none';

    try {
        // Fetch counts for all collections
        const [studentsSnap, deptsSnap, semsSnap, subjectsSnap, marksSnap] = await Promise.all([
            getDocs(collection(db, 'students')),
            getDocs(collection(db, 'departments')),
            getDocs(collection(db, 'semesters')),
            getDocs(collection(db, 'subjects')),
            getDocs(collection(db, 'marks'))
        ]);

        let studentCount = 0;
        studentsSnap.forEach(d => {
            if (d.data().role !== 'admin') studentCount++;
        });

        // Update UI
        document.getElementById('totalStudents').innerText = studentCount;
        document.getElementById('totalDepartments').innerText = deptsSnap.size;
        document.getElementById('totalSemesters').innerText = semsSnap.size;
        document.getElementById('totalSubjects').innerText = subjectsSnap.size;
        document.getElementById('totalMarks').innerText = marksSnap.size;

        loading.classList.remove('active');
        grid.style.display = 'grid';

    } catch (error) {
        console.error("Error loading statistics: ", error);
        loading.innerHTML = '<p style="color: var(--danger)">Error loading dashboard data.</p>';
    }
}

// Initialize
document.addEventListener('DOMContentLoaded', loadStatistics);
