import { auth, db, onAuthStateChanged, signOut, doc, getDoc, collection, getDocs } from './firebase-config.js';

const studentName = document.getElementById('studentName');
const semestersContainer = document.getElementById('semestersContainer');

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = 'index.html';
        return;
    }

    try {
        const userDoc = await getDoc(doc(db, "students", user.uid));
        if (userDoc.exists()) {
            const userData = userDoc.data();

            if (userData.role !== 'student' || userData.deleted === true || userData.isActive === false) {
                window.location.href = 'index.html';
                return;
            }

            studentName.textContent = `${userData.name}`;
            document.getElementById('studentRoll').textContent = `Roll Number: ${userData.rollNumber || 'N/A'}`;
            if (userData.name) {
                document.getElementById('avatarInitial').textContent = userData.name.charAt(0).toUpperCase();
            }

            semestersContainer.innerHTML = '<p>Loading your academic records...</p>';

            // Fetch dynamic references
            const [deptsSnap, semsSnap, subjectsSnap, marksSnap] = await Promise.all([
                getDocs(collection(db, 'departments')),
                getDocs(collection(db, 'semesters')),
                getDocs(collection(db, 'subjects')),
                getDocs(collection(db, 'marks'))
            ]);

            const deptMap = {};
            deptsSnap.forEach(d => deptMap[d.id] = d.data().departmentName);
            document.getElementById('studentDept').textContent = `Department: ${deptMap[userData.departmentId] || userData.department || 'N/A'}`;

            const semMap = {};
            // Array of semester objects for ordering later
            const semsList = [];
            semsSnap.forEach(s => {
                const data = s.data();
                semMap[s.id] = data;
                semsList.push({ id: s.id, ...data });
            });
            semsList.sort((a, b) => parseInt(a.semesterNumber) - parseInt(b.semesterNumber));

            const subMap = {};
            // Group subjects by semester ID for this specific department
            const deptSubjectsBySem = {};
            subjectsSnap.forEach(s => {
                const subData = s.data();
                subMap[s.id] = subData;

                if (subData.departmentId === userData.departmentId) {
                    if (!deptSubjectsBySem[subData.semesterId]) deptSubjectsBySem[subData.semesterId] = [];
                    deptSubjectsBySem[subData.semesterId].push({ id: s.id, ...subData });
                }
            });

            // Get this student's marks mapping
            const myMarks = {}; // [subjectId] = marksValue
            marksSnap.forEach(m => {
                const mData = m.data();
                if (mData.studentId === user.uid) {
                    myMarks[mData.subjectId] = parseInt(mData.marks) || 0;
                }
            });

            semestersContainer.innerHTML = ''; // clear

            let grandTotal = 0;
            let maxPossibleFinal = 0;
            let passedSemesters = 0;

            // Iterate visually over all semesters that have subjects tied to this student's department
            semsList.forEach(sem => {
                const subjectsForThisSem = deptSubjectsBySem[sem.id];
                if (!subjectsForThisSem || subjectsForThisSem.length === 0) return; // Skip if no subjects for this sem/dept

                let semTotal = 0;
                let semMax = 0;
                let isPass = true;
                let subjectsHtml = '';

                subjectsForThisSem.forEach(sub => {
                    const mark = myMarks[sub.id] || 0;
                    semTotal += mark;

                    // Compute max marks dynamically (assume 100 default, practicals 150)
                    // We'll just default to 100 unless subject title hints otherwise, or keep it uniform.
                    // For now, based on previous logic, we can say if subject is "MDC" or "Skills" it's 50
                    let maxMark = 100;
                    if (['IG MDC', 'TG Skills'].includes(sub.subjectName) || ['IG', 'TG Skills'].includes(sub.subjectName)) {
                        maxMark = 50;
                    }
                    // To handle the 150 point practical departments from before
                    else if (sub.subjectName.includes('M9') || sub.subjectName.includes('M10') || sub.subjectName.includes('M11') || sub.subjectName.includes('Minor')) {
                        const practicalDeptsNames = ['B.Sc. - Fisheries', 'B.Sc. - CAQ', 'B.Sc. - CHEMISTRY', 'B.Sc. - ELECTRONICS', 'B.Sc. - Computer Science', 'B.Sc. - Zoology'];
                        if (practicalDeptsNames.includes(deptMap[userData.departmentId] || userData.department)) {
                            maxMark = 150;
                        }
                    }
                    semMax += maxMark;

                    // Passing criteria: >=35 on 100, >=17 on 50, let's just assume 35%
                    const passMark = Math.ceil(maxMark * 0.35);
                    const subPass = mark >= passMark;
                    if (!subPass) isPass = false;

                    const subStatus = subPass
                        ? `<span style="color: var(--success); font-weight: bold; font-size: 0.8rem; text-transform: uppercase;">pass</span>`
                        : `<span style="color: var(--error); font-weight: bold; font-size: 0.8rem; text-transform: uppercase;">fail</span>`;

                    subjectsHtml += `
                        <div class="mark-item" style="flex-direction: column; align-items: flex-start;">
                            <span style="font-size: 0.9rem; color: var(--text-secondary);">${sub.subjectName}</span>
                            <div style="display: flex; justify-content: space-between; align-items: center; width: 100%; margin-top: 5px;">
                                <span style="font-size: 1.2rem;">${mark} <span style="font-size:0.8rem;color:var(--text-secondary)">/ ${maxMark}</span></span>
                                ${subStatus}
                            </div>
                        </div>
                    `;
                });

                grandTotal += semTotal;
                maxPossibleFinal += semMax;
                if (isPass) passedSemesters++;

                const average = semMax > 0 ? ((semTotal / semMax) * 100).toFixed(2) : 0;
                const statusText = isPass ? "PASS" : "FAIL";
                const statusColor = isPass ? "var(--success)" : "var(--error)";

                const cardHtml = `
                    <div class="marks-card">
                        <h3 style="color: #c084fc; margin-bottom: 1rem;">${sem.semesterName}</h3>
                        <div class="marks-list">
                            ${subjectsHtml}
                            <div class="mark-item total" style="flex-direction: column; align-items: flex-start;">
                                <span style="font-size: 0.9rem; color: var(--text-secondary); margin-bottom: 5px;">Semester Total</span>
                                <div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
                                    <span>${semTotal} / ${semMax}</span>
                                </div>
                            </div>
                            <div class="mark-item" style="flex-direction: column; align-items: flex-start; border-bottom: 1px solid var(--surface-border); padding: 1rem 0;">
                                <span style="font-size: 0.9rem; color: var(--text-secondary); margin-bottom: 5px;">Result Status</span>
                                <div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
                                    <span style="color: ${statusColor}; font-weight: bold; font-size: 1.2rem;">${statusText}</span>
                                </div>
                            </div>
                            <div class="mark-item average">
                                ${average}%
                            </div>
                        </div>
                    </div>
                `;
                semestersContainer.innerHTML += cardHtml;
            });

            if (semsList.length === 0 || maxPossibleFinal === 0) {
                semestersContainer.innerHTML = '<div class="marks-card" style="text-align:center;"><p style="color:var(--text-secondary);">No academic records found for your assigned department.</p></div>';
            } else {
                // Grand Total Card at Bottom
                const grandAvg = maxPossibleFinal > 0 ? ((grandTotal / maxPossibleFinal) * 100).toFixed(2) : 0;
                // Count how many semesters they actually took
                let semsTaken = semsList.filter(s => deptSubjectsBySem[s.id] && deptSubjectsBySem[s.id].length > 0).length;
                const overallPass = passedSemesters === semsTaken;
                const overallText = overallPass ? "PASS" : "FAIL";
                const overallColor = overallPass ? "var(--success)" : "var(--error)";

                semestersContainer.innerHTML += `
                    <div class="marks-card" style="border: 2px solid #818cf8; background: rgba(129, 140, 248, 0.05);">
                        <h3 style="text-align: center; color: #818cf8; font-size: 1.5rem;">Cumulative Performance</h3>
                        <div class="mark-item total" style="justify-content: center; font-size: 1.5rem; border:none;">
                            GRAND TOTAL: &nbsp; <span style="color: var(--text-primary);">${grandTotal} / ${maxPossibleFinal}</span>
                        </div>
                        <div class="mark-item" style="justify-content: center; font-size: 1.5rem; border:none; color: ${overallColor}; font-weight: bold;">
                            OVERALL STATUS: &nbsp; ${overallText}
                        </div>
                        <div class="mark-item average" style="background: var(--primary); color: white;">
                            OVERALL AVERAGE: ${grandAvg}%
                        </div>
                    </div>
                `;
            }

        } else {
            window.location.href = 'index.html';
        }
    } catch (error) {
        console.error("Error loading user data:", error);
    }
});

// Logout
document.getElementById('logoutBtn').addEventListener('click', () => {
    signOut(auth).then(() => {
        window.location.href = 'index.html';
    });
});
