import { auth, db, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, doc, setDoc, getDoc, collection, getDocs } from './firebase-config.js';

const loginPanel = document.getElementById('loginPanel');
const registerPanel = document.getElementById('registerPanel');
const showRegister = document.getElementById('showRegister');
const showLogin = document.getElementById('showLogin');

// Toggle panels
if (showRegister && showLogin) {
    showRegister.addEventListener('click', (e) => {
        e.preventDefault();
        loginPanel.style.display = 'none';
        registerPanel.style.display = 'block';
    });

    showLogin.addEventListener('click', (e) => {
        e.preventDefault();
        registerPanel.style.display = 'none';
        loginPanel.style.display = 'block';
    });
}

// Toggle Password Visibility
document.querySelectorAll('.toggle-password').forEach(button => {
    button.addEventListener('click', () => {
        const targetId = button.getAttribute('data-target');
        const input = document.getElementById(targetId);

        if (input.type === 'password') {
            input.type = 'text';
            button.textContent = '🙈'; // Monkey covering eyes or crossed eye icon
        } else {
            input.type = 'password';
            button.textContent = '👁️';
        }
    });
});

// Redirect if already logged in
onAuthStateChanged(auth, async (user) => {
    if (user && window.location.pathname.endsWith('index.html') || user && window.location.pathname === '/' || user && window.location.pathname.endsWith('student-management/')) {
        const userDoc = await getDoc(doc(db, "students", user.uid));
        if (userDoc.exists()) {
            const userData = userDoc.data();

            // Enforcement: Check if user is deactivated or deleted
            if (userData.isActive === false || userData.deleted === true) {
                await signOut(auth);
                const errorEl = document.getElementById('loginError');
                if (errorEl) {
                    errorEl.textContent = "Your account has been deactivated or removed by the Administrator.";
                    errorEl.style.display = 'block';
                }
                return;
            }

            if (userData.role === 'admin') {
                window.location.href = 'admin/dashboard.html';
            } else {
                window.location.href = 'student-dashboard.html';
            }
        }
    }
});

// Fetch departments for signup
let defaultSemesterId = null;

async function loadDepartments() {
    const regDept = document.getElementById('regDept');
    if (regDept) {
        try {
            const deptsSnap = await getDocs(collection(db, 'departments'));
            regDept.innerHTML = '<option value="">Select Department</option>';
            deptsSnap.forEach(d => {
                regDept.innerHTML += `<option value="${d.id}">${d.data().departmentName}</option>`;
            });
            regDept.innerHTML += `<option value="other">Other</option>`;

            // Grab Semester 1 ID logically to assign new students
            const semsSnap = await getDocs(collection(db, 'semesters'));
            semsSnap.forEach(s => {
                if (s.data().semesterNumber === "1") {
                    defaultSemesterId = s.id;
                }
            });
        } catch (e) {
            console.error("Error loading departments: ", e);
            regDept.innerHTML = '<option value="">Error loading</option>';
        }
    }
}

// In type="module" scripts the DOM is already parsed, so we can run this directly.
loadDepartments();


// Register
const registerForm = document.getElementById('registerForm');
if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('regEmail').value;
        const password = document.getElementById('regPassword').value;
        const name = document.getElementById('regName').value;
        let dept = document.getElementById('regDept').value;

        if (dept === 'other') {
            const otherVal = document.getElementById('regOtherDept').value;
            dept = otherVal ? otherVal : 'Other';
        }

        const roll = document.getElementById('regRoll').value;
        const code = document.getElementById('regCode').value;
        const errorEl = document.getElementById('regError');
        const submitBtn = document.querySelector('#registerForm .btn-primary');

        submitBtn.disabled = true;
        submitBtn.textContent = 'Creating Account...';
        errorEl.style.display = 'none';

        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;

            let role = 'student';
            if (code === 'admin123') role = 'admin';

            // Store in Firestore
            await setDoc(doc(db, "students", user.uid), {
                name: name,
                rollNumber: roll,
                departmentId: dept,
                semesterId: defaultSemesterId || null,
                email: email,
                role: role,
                isActive: true,
                deleted: false
            });

            if (role === 'admin') {
                window.location.href = 'admin/dashboard.html';
            } else {
                window.location.href = 'student-dashboard.html';
            }
        } catch (error) {
            errorEl.textContent = error.message;
            errorEl.style.display = 'block';
            submitBtn.disabled = false;
            submitBtn.textContent = 'Sign Up';
        }
    });
}

// Login
const loginForm = document.getElementById('loginForm');
if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('loginEmail').value;
        const password = document.getElementById('loginPassword').value;
        const errorEl = document.getElementById('loginError');
        const submitBtn = document.querySelector('#loginForm .btn-primary');

        submitBtn.disabled = true;
        submitBtn.textContent = 'Signing In...';
        errorEl.style.display = 'none';

        try {
            await signInWithEmailAndPassword(auth, email, password);
            // Redirection is handled by onAuthStateChanged
        } catch (error) {
            errorEl.textContent = "Invalid email or password.";
            errorEl.style.display = 'block';
            submitBtn.disabled = false;
            submitBtn.textContent = 'Sign In';
        }
    });
}
