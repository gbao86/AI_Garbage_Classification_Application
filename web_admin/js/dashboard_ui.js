import { db, handleLogout, checkAdminPermissions } from './auth.js';
import * as api from './dashboard_api.js';

// Expose core variables/functions
window.db = db;
window.handleLogout = handleLogout;

// Mobile Sidebar Drawer Controller
window.toggleMobileSidebar = (forceState) => {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (!sidebar) return;
    const isClosed = sidebar.classList.contains('-translate-x-full');
    const shouldOpen = typeof forceState === 'boolean' ? forceState : isClosed;
    if (shouldOpen) {
        sidebar.classList.remove('-translate-x-full');
        backdrop?.classList.remove('hidden');
    } else {
        sidebar.classList.add('-translate-x-full');
        backdrop?.classList.add('hidden');
    }
};

window.toggleTheme = () => {
    const isDark = document.documentElement.classList.contains('dark');
    if (isDark) {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('ecosort_theme', 'light');
    } else {
        document.documentElement.classList.add('dark');
        localStorage.setItem('ecosort_theme', 'dark');
    }
    updateThemeToggleUI();
};

function updateThemeToggleUI() {
    const isDark = document.documentElement.classList.contains('dark');
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) {
        btn.innerHTML = isDark ? `
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"></path>
            </svg>
            <span>Giao diện sáng</span>
        ` : `
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"></path>
            </svg>
            <span>Giao diện tối</span>
        `;
    }

    const mobileBtns = document.querySelectorAll('.mobile-theme-btn');
    mobileBtns.forEach(mBtn => {
        mBtn.innerHTML = isDark ? `
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"></path>
            </svg>
        ` : `
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"></path>
            </svg>
        `;
    });
}

// Init theme UI on load
updateThemeToggleUI();

// UI View State
let allSubmissions = [];
let wasteGroups = [];
let userPage = 1;
const USER_LIMIT = 25;
let currentUserRole = 'admin'; // Will be set during init
let privilegedActions = [];
let paPage = 1;
const PA_LIMIT = 25;

const ACTION_TYPE_MAP = {
    'promote_user_admin': 'Nâng cấp User lên Admin',
    'demote_admin': 'Hạ cấp Admin xuống User',
    'toggle_kill_switch': 'Ngắt khẩn cấp (Kill Switch)',
    'delete_collection_point': 'Xóa điểm bỏ rác',
    'purge_user_data': 'Xóa dữ liệu người dùng',
    'other': 'Hành động khác'
};

const STATE_BADGE_MAP = {
    'draft': '<span class="status-dot status-dot-neutral">Bản thảo</span>',
    'awaiting_second_approval': '<span class="status-dot status-dot-warning">Chờ duyệt lần 2</span>',
    'approved': '<span class="status-dot status-dot-success">Đã duyệt (chờ thực thi)</span>',
    'rejected': '<span class="status-dot status-dot-danger">Đã từ chối</span>',
    'executed': '<span class="status-dot status-dot-success">Đã thực thi</span>',
    'expired': '<span class="status-dot status-dot-neutral">Đã hết hạn</span>'
};

// UI Helper functions
function slugify(str) {
    return String(str)
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9 -]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');
}

function escapeHTML(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function generateSecureRandomString(length = 4) {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const array = new Uint8Array(length);
    (window.crypto || crypto).getRandomValues(array);
    let result = '';
    for (let i = 0; i < length; i++) {
        result += chars[array[i] % chars.length];
    }
    return result;
}

// -------------------------------------------------------------
// TAB 1: SUBMISSIONS MANAGEMENT
// -------------------------------------------------------------
window.fetchSubmissions = async () => {
    const grid = document.getElementById('grid-submissions');
    const loader = document.getElementById('loader-submissions');
    const status = document.getElementById('filter-status').value;

    loader.classList.remove('hidden');
    grid.innerHTML = '';

    try {
        allSubmissions = await api.apiFetchSubmissions(status);
        loader.classList.add('hidden');

        if (allSubmissions.length === 0) {
            grid.innerHTML = `<div class="col-span-full py-16 text-center text-sm" style="color: var(--text-muted);">Không có báo cáo nào ở trạng thái này.</div>`;
            return;
        }

        allSubmissions.forEach(item => {
            const card = document.createElement('div');
            card.className = 'surface-card-interactive rounded-xl overflow-hidden flex flex-col justify-between';
            card.innerHTML = `
                <div class="aspect-[16/10] relative overflow-hidden" style="background-color: var(--bg-subtle); border-bottom: 1px solid var(--border);">
                    ${item.scan_image_path ? `<img src="${escapeHTML(item.scan_image_path)}" class="w-full h-full object-cover" alt="${escapeHTML(item.suggested_name_vi || 'Ảnh rác thải')}">` : '<div class="w-full h-full flex items-center justify-center text-[13px]" style="color: var(--text-muted);">Không có ảnh</div>'}
                </div>
                <div class="p-4 flex-1 flex flex-col justify-between gap-4">
                    <div>
                        <h3 class="font-semibold text-[15px] truncate" style="color: var(--text-primary);">${escapeHTML(item.suggested_name_vi || 'Yêu cầu mới')}</h3>
                        <p class="text-[13px] mt-1 truncate" style="color: var(--text-secondary);">AI đề xuất: <span style="color: var(--accent-text); font-weight: 500;">${escapeHTML(item.tflite_top_label || 'Chưa phân loại')}</span></p>
                    </div>

                    <div class="flex gap-2 pt-3" style="border-top: 1px solid var(--border);">
                        <button onclick="showDetail('${escapeHTML(item.id)}')" class="btn-secondary flex-1 h-8 text-[13px]">Chi tiết</button>
                        ${status === 'pending_review' ? `
                            <button onclick="updateStatus('${escapeHTML(item.id)}', 'rejected')" class="btn-danger-soft h-8 px-3 text-[13px]">Từ chối</button>
                        ` : ''}
                    </div>
                </div>
            `;
            grid.appendChild(card);
        });
    } catch (e) {
        loader.classList.add('hidden');
        grid.innerHTML = '';
        const errorDiv = document.createElement('div');
        errorDiv.className = 'col-span-full p-4 rounded-xl text-sm font-medium';
        errorDiv.style.cssText = 'background-color: var(--danger-soft); border: 1px solid var(--danger-border); color: var(--danger);';
        errorDiv.textContent = `Lỗi: ${e && e.message ? e.message : 'Không xác định'}`;
        grid.appendChild(errorDiv);
    }
};

window.showDetail = (id) => {
    const item = allSubmissions.find(s => s.id === id);
    if (!item) return;

    const content = document.getElementById('detail-content');
    const confidence = typeof item.tflite_confidence === 'number' ? `${(item.tflite_confidence * 100).toFixed(1)}%` : 'N/A';
    content.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div class="rounded-lg overflow-hidden flex items-center justify-center min-h-[190px]" style="background-color: var(--bg-subtle); border: 1px solid var(--border);">
                ${item.scan_image_path ? `<img src="${escapeHTML(item.scan_image_path)}" class="w-full h-full object-contain" alt="${escapeHTML(item.suggested_name_vi || 'Ảnh báo cáo')}">` : '<p class="p-8 text-center text-[13px]" style="color: var(--text-muted);">Không có ảnh</p>'}
            </div>
            <dl class="divide-y" style="border-color: var(--border);">
                <div class="pb-3">
                    <dt class="text-[13px]" style="color: var(--text-muted);">Tên đề xuất</dt>
                    <dd class="text-[15px] font-semibold mt-0.5" style="color: var(--text-primary);">${escapeHTML(item.suggested_name_vi || 'N/A')}</dd>
                </div>
                <div class="py-3" style="border-color: var(--border);">
                    <dt class="text-[13px]" style="color: var(--text-muted);">Nhãn AI (TFLite)</dt>
                    <dd class="text-sm font-medium mt-0.5 tabular-nums" style="color: var(--accent-text);">${escapeHTML(item.tflite_top_label || 'N/A')} (${confidence})</dd>
                </div>
                <div class="pt-3" style="border-color: var(--border);">
                    <dt class="text-[13px]" style="color: var(--text-muted);">Trạng thái</dt>
                    <dd class="text-sm font-medium mt-0.5" style="color: var(--text-primary);">${escapeHTML(item.status)}</dd>
                </div>
            </dl>
        </div>
        <div class="pt-4" style="border-top: 1px solid var(--border);">
            <p class="text-[13px] font-medium" style="color: var(--text-muted);">Phân tích Gemini</p>
            <p class="text-sm mt-1 leading-relaxed" style="color: var(--text-primary);">${escapeHTML(item.gemini_payload?.result_text || 'Chưa có phân tích')}</p>
        </div>
        <div class="pt-4" style="border-top: 1px solid var(--border);">
            <p class="text-[13px] font-medium" style="color: var(--text-muted);">Kiến thức bổ sung (Fun fact)</p>
            <p class="text-sm mt-1 leading-relaxed" style="color: var(--text-secondary);">${escapeHTML(item.suggested_fun_fact || 'Chưa có')}</p>
        </div>
        ${item.status === 'pending_review' ? `
            <div class="pt-4 flex justify-end gap-2.5" style="border-top: 1px solid var(--border);">
                <button onclick="updateStatus('${escapeHTML(item.id)}', 'rejected')" class="btn-danger-soft h-9 px-4 text-sm">Từ chối</button>
                <button onclick="approveWithData('${escapeHTML(item.id)}')" class="btn-primary h-9 px-5 text-sm">Duyệt vào hệ thống</button>
            </div>
        ` : ''}
    `;

    document.getElementById('detail-modal').classList.remove('hidden');
    document.getElementById('detail-modal').classList.add('flex');
};

window.closeDetailModal = () => {
    document.getElementById('detail-modal').classList.add('hidden');
    document.getElementById('detail-modal').classList.remove('flex');
};

window.fetchWasteGroups = async () => {
    try {
        wasteGroups = await api.apiFetchWasteGroups();
        const select = document.getElementById('approve-group');
        if (select) {
            select.innerHTML = '<option value="">-- Chọn nhóm rác --</option>';
            wasteGroups.forEach(g => {
                select.innerHTML += `<option value="${g.id}">${g.id}: ${g.name_vi}</option>`;
            });
        }
    } catch (e) {
        console.error('Lỗi tải nhóm rác:', e);
    }
};

window.approveWithData = (id) => {
    const item = allSubmissions.find(s => s.id === id);
    if (!item) return;

    document.getElementById('approve-id').value = item.id;
    document.getElementById('approve-image-url').value = item.scan_image_path || '';
    document.getElementById('approve-name').value = item.suggested_name_vi || '';
    document.getElementById('approve-funfact').value = item.suggested_fun_fact || '';

    // Guess group based on AI label if possible, or leave empty
    document.getElementById('approve-group').value = '';

    document.getElementById('approve-modal').classList.remove('hidden');
    document.getElementById('approve-modal').classList.add('flex');
};

window.closeApproveModal = () => {
    document.getElementById('approve-modal').classList.add('hidden');
    document.getElementById('approve-modal').classList.remove('flex');
};

window.submitApproveData = async () => {
    const btn = document.getElementById('btn-submit-approve');
    const id = document.getElementById('approve-id').value;
    const imageUrl = document.getElementById('approve-image-url').value;
    const nameVi = document.getElementById('approve-name').value.trim();
    const groupId = document.getElementById('approve-group').value;
    const funFact = document.getElementById('approve-funfact').value.trim();

    if (!nameVi || !groupId) return alert('Vui lòng nhập tên và chọn nhóm rác!');

    let slug = slugify(nameVi);
    slug += '-' + generateSecureRandomString(4);

    btn.disabled = true;
    btn.innerText = 'Đang lưu...';

    try {
        const { data: { session } } = await db.auth.getSession();
        const userId = session?.user?.id;

        await api.apiInsertWasteDictionary({
            slug,
            nameVi,
            funFact,
            imageUrl,
            groupId,
            userId
        });

        await api.apiUpdateSubmissionStatus(id, 'approved');

        alert('Đã duyệt và lưu vào từ điển thành công!');
        closeApproveModal();
        closeDetailModal();
        window.fetchSubmissions();
    } catch (e) {
        console.error(e);
        alert(e.message);
    } finally {
        btn.disabled = false;
        btn.innerText = 'Lưu vào từ điển';
    }
};

window.updateStatus = async (id, newStatus) => {
    try {
        await api.apiUpdateSubmissionStatus(id, newStatus);
        closeDetailModal();
        window.fetchSubmissions();
    } catch (e) {
        alert(e.message);
    }
};

window.switchTab = (tab) => {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('nav button').forEach(el => el.classList.remove('sidebar-active'));

    const targetTab = document.getElementById('tab-' + tab);
    const targetBtn = document.getElementById('btn-' + tab);
    if (targetTab) targetTab.classList.remove('hidden');
    if (targetBtn) targetBtn.classList.add('sidebar-active');

    // Close mobile drawer when tab selected
    window.toggleMobileSidebar(false);

    if (tab === 'analytics') window.fetchSystemAnalytics();
    if (tab === 'submissions') window.fetchSubmissions();
    if (tab === 'users') window.fetchUsers(1);
    if (tab === 'privileged_actions') window.fetchPrivilegedActions(1);
    if (tab === 'settings') window.fetchSystemSettings();
    if (tab === 'collection_points') window.fetchCollectionPoints(1);
    if (tab === 'game_questions') window.fetchGameQuestions(1);
};

// -------------------------------------------------------------
// TAB 2: USER MANAGEMENT
// -------------------------------------------------------------
function updateUserPagination(total) {
    const btnPrev = document.getElementById('btn-user-prev');
    const btnNext = document.getElementById('btn-user-next');
    const info = document.getElementById('user-page-info');

    const start = (userPage - 1) * USER_LIMIT + 1;
    const end = Math.min(userPage * USER_LIMIT, total);

    if (total === 0) {
        info.innerText = 'Không có dữ liệu';
        btnPrev.disabled = true;
        btnNext.disabled = true;
    } else {
        info.innerText = `Hiển thị ${start}-${end} trên ${total}`;
        btnPrev.disabled = userPage === 1;
        btnNext.disabled = end >= total;
    }
}

window.fetchUsers = async (page = 1) => {
    userPage = page;
    const tbody = document.getElementById('table-users');
    const loader = document.getElementById('loader-users');
    const search = document.getElementById('filter-user-search').value;
    const roleFilter = document.getElementById('filter-user-role').value;
    const statusFilter = document.getElementById('filter-user-status').value;

    tbody.innerHTML = '';
    loader.classList.remove('hidden');
    document.getElementById('user-page-info').innerText = 'Đang tải...';

    try {
        const data = await api.apiFetchUsers(userPage, USER_LIMIT, search);
        loader.classList.add('hidden');

        let filteredData = data || [];
        if (roleFilter) filteredData = filteredData.filter(u => u.role === roleFilter);
        if (statusFilter) {
            const isLocked = statusFilter === 'locked';
            filteredData = filteredData.filter(u => u.is_locked === isLocked);
        }

        if (filteredData.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" class="py-10 px-4 text-center text-sm" style="color: var(--text-muted);">Không tìm thấy người dùng nào.</td></tr>`;
            updateUserPagination(0);
            return;
        }

        const totalCount = data.length > 0 && data[0].total_count ? parseInt(data[0].total_count) : filteredData.length;

        filteredData.forEach(u => {
            const tr = document.createElement('tr');
            tr.className = 'transition-colors duration-150';
            tr.style.borderBottom = '1px solid var(--border)';

            const roleLabel = u.role === 'super_admin' ? 'Super Admin' : u.role === 'admin' ? 'Admin' : 'User';
            const roleTagClass = u.role === 'super_admin'
                ? 'role-tag role-tag-super'
                : u.role === 'admin'
                    ? 'role-tag role-tag-admin'
                    : 'role-tag role-tag-user';

            const statusHtml = u.is_locked
                ? '<span class="status-dot status-dot-danger">Bị khóa</span>'
                : '<span class="status-dot status-dot-success">Hoạt động</span>';

            const isProtected = u.role === 'super_admin' && currentUserRole !== 'super_admin';

            tr.innerHTML = `
                <td class="py-3.5 px-4">
                    <div class="flex items-center gap-3">
                        <div class="w-8 h-8 rounded-full flex items-center justify-center font-medium text-[13px] shrink-0" style="background-color: var(--bg-subtle); color: var(--text-primary); border: 1px solid var(--border);">
                            ${escapeHTML((u.display_name || u.email || '?').charAt(0).toUpperCase())}
                        </div>
                        <div class="min-w-0">
                            <p class="font-medium text-sm truncate" style="color: var(--text-primary);">${escapeHTML(u.display_name || 'Chưa cập nhật')}</p>
                            <p class="text-[13px] truncate" style="color: var(--text-muted);">${escapeHTML(u.email || 'Ẩn email')}</p>
                        </div>
                    </div>
                </td>
                <td class="py-3.5 px-4"><span class="${roleTagClass}">${roleLabel}</span></td>
                <td class="py-3.5 px-4">${statusHtml}</td>
                <td class="py-3.5 px-4 text-[13px] tabular-nums" style="color: var(--text-secondary);">${u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleString('vi-VN') : 'Chưa có dữ liệu'}</td>
                <td class="py-3.5 px-4 text-right">
                    <button onclick="openUserActionModal('${escapeHTML(u.id)}', '${escapeHTML(u.email)}', '${escapeHTML(u.role)}', ${u.is_locked})"
                        class="btn-secondary h-8 px-3 text-[13px]"
                        ${isProtected ? 'disabled title="Không có quyền thao tác lên Super Admin"' : ''}>
                        Quản lý
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        updateUserPagination(totalCount);
    } catch (e) {
        loader.classList.add('hidden');
        tbody.innerHTML = `<tr><td colspan="5" class="py-10 px-4 text-center text-sm font-medium" style="color: var(--danger);">Lỗi: ${escapeHTML(e.message)}</td></tr>`;
    }
};

window.changeUserPage = (delta) => {
    window.fetchUsers(userPage + delta);
};

window.openUserActionModal = (id, email, role, isLocked) => {
    if (role === 'super_admin' && currentUserRole !== 'super_admin') {
        return alert('Từ chối truy cập: Bạn không có quyền thao tác lên tài khoản Super Admin.');
    }

    document.getElementById('action-user-id').value = id;
    document.getElementById('action-user-locked').value = isLocked;
    document.getElementById('user-action-email').innerText = email !== 'undefined' && email ? email : 'ID: ' + id;
    
    document.getElementById('user-action-modal').dataset.targetRole = role;

    const btnBan = document.getElementById('btn-toggle-ban');
    const inputReason = document.getElementById('ban-reason');

    if (isLocked) {
        btnBan.innerText = 'Mở khóa tài khoản';
        btnBan.className = 'btn-primary w-full py-2 text-[13px]';
        inputReason.classList.add('hidden');
    } else {
        btnBan.innerText = 'Khóa tài khoản';
        btnBan.className = 'btn-danger w-full py-2 text-[13px]';
        inputReason.classList.remove('hidden');
        inputReason.value = '';
    }

    const btnPromote = document.getElementById('btn-request-promote');
    const btnDemote = document.getElementById('btn-request-demote');
    const roleSection = document.getElementById('user-role-actions-section');

    db.auth.getUser().then(({ data: { user } }) => {
        const isSelf = user && user.id === id;
        if (isSelf) {
            roleSection.classList.add('hidden');
        } else {
            roleSection.classList.remove('hidden');
            if (role === 'user') {
                btnPromote.classList.remove('hidden');
                btnDemote.classList.add('hidden');
            } else if (role === 'admin') {
                btnPromote.classList.add('hidden');
                btnDemote.classList.remove('hidden');
            } else {
                roleSection.classList.add('hidden');
            }
        }
    }).catch(e => {
        console.error(e);
    });

    document.getElementById('user-action-modal').classList.remove('hidden');
};

window.closeUserActionModal = () => {
    document.getElementById('user-action-modal').classList.add('hidden');
};

window.toggleBanUser = async () => {
    const id = document.getElementById('action-user-id').value;
    const isLockedStr = document.getElementById('action-user-locked').value;
    const isCurrentlyLocked = isLockedStr === 'true';
    const reason = document.getElementById('ban-reason').value.trim();

    if (!isCurrentlyLocked && !reason) {
        return alert('Vui lòng nhập lý do khóa tài khoản!');
    }

    if (!confirm(`Bạn chắc chắn muốn ${isCurrentlyLocked ? 'mở khóa' : 'khóa'} tài khoản này?`)) return;

    try {
        await api.apiBanUser(id, reason, !isCurrentlyLocked);
        alert(`Đã ${isCurrentlyLocked ? 'mở khóa' : 'khóa'} thành công!`);
        closeUserActionModal();
        window.fetchUsers(userPage);
    } catch (e) {
        console.error(e);
        alert('Lỗi: ' + e.message);
    }
};

window.resetUserPassword = async () => {
    const email = document.getElementById('user-action-email').innerText;
    if (email.startsWith('ID:')) return alert('Không có email của user này để gửi link reset.');

    if (!confirm(`Gửi email đặt lại mật khẩu tới: ${email}?`)) return;

    try {
        await api.apiResetUserPassword(email);
        alert('Đã gửi link đặt lại mật khẩu thành công! Yêu cầu user kiểm tra hòm thư.');
    } catch (e) {
        console.error(e);
        alert('Lỗi: ' + e.message);
    }
};

window.viewUserAuditLogs = () => {
    alert('Tính năng xem Audit Logs đang được xây dựng (Sẽ nạp từ bảng public.audit_logs)');
};

window.requestRolePromotion = async () => {
    const targetUserId = document.getElementById('action-user-id').value;
    const targetEmail = document.getElementById('user-action-email').innerText;
    const reason = prompt('Nhập lý do đề xuất nâng quyền Admin (Bắt buộc):');
    if (!reason) return;

    try {
        const { data: { session } } = await db.auth.getSession();
        const currentUserId = session?.user?.id;

        await api.apiInsertPrivilegedAction({
            actionType: 'promote_user_admin',
            payload: { user_id: targetUserId, email: targetEmail },
            requesterId: currentUserId,
            reason: reason
        });

        alert('Đã gửi đề xuất nâng cấp quyền Admin! Yêu cầu cần một Admin/Super Admin khác phê duyệt để có hiệu lực.');
        closeUserActionModal();
    } catch (e) {
        alert('Lỗi: ' + e.message);
    }
};

window.requestRoleDemotion = async () => {
    const targetUserId = document.getElementById('action-user-id').value;
    const targetEmail = document.getElementById('user-action-email').innerText;
    const reason = prompt('Nhập lý do đề xuất hạ quyền Admin xuống User (Bắt buộc):');
    if (!reason) return;

    try {
        const { data: { session } } = await db.auth.getSession();
        const currentUserId = session?.user?.id;

        await api.apiInsertPrivilegedAction({
            actionType: 'demote_admin',
            payload: { user_id: targetUserId, email: targetEmail },
            requesterId: currentUserId,
            reason: reason
        });

        alert('Đã gửi đề xuất hạ quyền Admin! Yêu cầu cần một Admin/Super Admin khác phê duyệt để có hiệu lực.');
        closeUserActionModal();
    } catch (e) {
        alert('Lỗi: ' + e.message);
    }
};

// -------------------------------------------------------------
// TAB 3: PRIVILEGED ACTIONS & SYSTEM CONFIG
// -------------------------------------------------------------
function updatePAPagination(total) {
    const btnPrev = document.getElementById('btn-pa-prev');
    const btnNext = document.getElementById('btn-pa-next');
    const info = document.getElementById('pa-page-info');

    const start = (paPage - 1) * PA_LIMIT + 1;
    const end = Math.min(paPage * PA_LIMIT, total);

    if (total === 0) {
        info.innerText = 'Không có dữ liệu';
        btnPrev.disabled = true;
        btnNext.disabled = true;
    } else {
        info.innerText = `Hiển thị ${start}-${end} trên ${total}`;
        btnPrev.disabled = paPage === 1;
        btnNext.disabled = end >= total;
    }
}

window.fetchPrivilegedActions = async (page = 1) => {
    paPage = page;
    const tbody = document.getElementById('table-privileged-actions');
    const loader = document.getElementById('loader-privileged-actions');
    const stateFilter = document.getElementById('filter-pa-state').value;

    tbody.innerHTML = '';
    loader.classList.remove('hidden');
    document.getElementById('pa-page-info').innerText = 'Đang tải...';

    try {
        const profiles = await api.apiFetchAllProfiles();
        const profilesMap = {};
        profiles.forEach(p => profilesMap[p.id] = p.display_name || p.id);

        const fromIndex = (paPage - 1) * PA_LIMIT;
        const toIndex = fromIndex + PA_LIMIT - 1;

        const { data, count } = await api.apiFetchPrivilegedActions(stateFilter, fromIndex, toIndex);
        loader.classList.add('hidden');
        privilegedActions = data || [];

        if (privilegedActions.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="py-10 px-4 text-center text-sm" style="color: var(--text-muted);">Không có yêu cầu đặc quyền nào.</td></tr>';
            updatePAPagination(0);
            return;
        }

        privilegedActions.forEach(item => {
            const tr = document.createElement('tr');
            tr.className = 'transition-colors duration-150';
            tr.style.borderBottom = '1px solid var(--border)';

            const actionName = ACTION_TYPE_MAP[item.action_type] || item.action_type;
            const stateHtml = STATE_BADGE_MAP[item.state] || item.state;
            const requesterName = profilesMap[item.requester_id] || 'N/A';

            tr.innerHTML = `
                <td class="py-3.5 px-4">
                    <p class="font-medium text-sm" style="color: var(--text-primary);">${escapeHTML(actionName)}</p>
                    <p class="text-[13px] tabular-nums mt-0.5" style="color: var(--text-muted);">ID: ${escapeHTML(item.id)}</p>
                </td>
                <td class="py-3.5 px-4 text-sm" style="color: var(--text-primary);">${escapeHTML(requesterName)}</td>
                <td class="py-3.5 px-4">${stateHtml}</td>
                <td class="py-3.5 px-4 text-[13px] tabular-nums" style="color: var(--text-secondary);">${new Date(item.created_at).toLocaleString('vi-VN')}</td>
                <td class="py-3.5 px-4 text-right">
                    <button onclick="showPADetail('${escapeHTML(item.id)}')" class="btn-secondary h-8 px-3 text-[13px]">
                        Chi tiết
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        updatePAPagination(count || 0);
    } catch (e) {
        loader.classList.add('hidden');
        tbody.innerHTML = `<tr><td colspan="5" class="py-10 px-4 text-center text-sm font-medium" style="color: var(--danger);">Lỗi: ${escapeHTML(e.message)}</td></tr>`;
    }
};

window.changePAPage = (delta) => {
    window.fetchPrivilegedActions(paPage + delta);
};

window.showPADetail = async (id) => {
    const item = privilegedActions.find(a => a.id === id);
    if (!item) return;

    const modal = document.getElementById('pa-detail-modal');
    const content = document.getElementById('pa-detail-content');
    content.innerHTML = '<p class="text-slate-500 dark:text-slate-400 font-medium text-center text-sm">Đang tải chi tiết phê duyệt...</p>';
    modal.classList.remove('hidden');

    try {
        const approvals = await api.apiFetchApprovals(id);
        const profiles = await api.apiFetchAllProfiles();
        const profilesMap = {};
        profiles.forEach(p => profilesMap[p.id] = p.display_name || p.id);

        const { data: { session } } = await db.auth.getSession();
        const currentUserId = session?.user?.id;

        const actionName = ACTION_TYPE_MAP[item.action_type] || item.action_type;
        const stateHtml = STATE_BADGE_MAP[item.state] || item.state;
        const requesterName = profilesMap[item.requester_id] || item.requester_id;

        const hasApproved = approvals && approvals.some(a => a.approver_id === currentUserId);
        const isRequester = item.requester_id === currentUserId;

        let approvalsHtml = '';
        if (approvals && approvals.length > 0) {
            approvalsHtml = approvals.map(a => `
                <div class="flex justify-between items-start py-2.5" style="border-bottom: 1px solid var(--border);">
                    <div>
                        <p class="font-medium text-sm" style="color: var(--text-primary);">${escapeHTML(profilesMap[a.approver_id] || a.approver_id)}</p>
                        <p class="text-[13px] mt-0.5" style="color: var(--text-secondary);">${escapeHTML(a.comment || 'Không có bình luận')}</p>
                    </div>
                    <span class="text-[13px] tabular-nums shrink-0" style="color: var(--text-muted);">${new Date(a.created_at).toLocaleString('vi-VN')}</span>
                </div>
            `).join('');
        } else {
            approvalsHtml = '<p class="text-[13px]" style="color: var(--text-muted);">Chưa có lượt phê duyệt nào.</p>';
        }

        const payloadStr = escapeHTML(JSON.stringify(item.payload, null, 2));

        content.innerHTML = `
            <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
                <dl class="divide-y" style="border-color: var(--border);">
                    <div class="pb-3">
                        <dt class="text-[13px]" style="color: var(--text-muted);">Loại hành động</dt>
                        <dd class="text-[15px] font-semibold mt-0.5" style="color: var(--text-primary);">${escapeHTML(actionName)}</dd>
                    </div>
                    <div class="py-3" style="border-color: var(--border);">
                        <dt class="text-[13px]" style="color: var(--text-muted);">Người yêu cầu</dt>
                        <dd class="text-sm font-medium mt-0.5" style="color: var(--text-primary);">${escapeHTML(requesterName)}</dd>
                    </div>
                    <div class="pt-3" style="border-color: var(--border);">
                        <dt class="text-[13px]" style="color: var(--text-muted);">Trạng thái</dt>
                        <dd class="mt-1">${stateHtml}</dd>
                    </div>
                </dl>
                <div class="flex flex-col">
                    <span class="text-[13px] font-medium mb-1.5" style="color: var(--text-muted);">Dữ liệu payload (JSON)</span>
                    <pre class="p-3 rounded-lg text-[13px] overflow-auto flex-1 max-h-[160px] tabular-nums" style="background-color: var(--bg-subtle); color: var(--text-primary); border: 1px solid var(--border);">${payloadStr}</pre>
                </div>
            </div>

            <div class="pt-4" style="border-top: 1px solid var(--border);">
                <p class="text-[13px] font-medium" style="color: var(--text-muted);">Lý do tạo yêu cầu</p>
                <p class="text-sm mt-1 leading-relaxed" style="color: var(--text-primary);">${escapeHTML(item.execution_note || 'N/A')}</p>
            </div>

            <div class="pt-4" style="border-top: 1px solid var(--border);">
                <p class="text-[13px] font-medium mb-2 tabular-nums" style="color: var(--text-muted);">Danh sách phê duyệt (${approvals ? approvals.length : 0}/2)</p>
                <div class="max-h-[160px] overflow-y-auto">
                    ${approvalsHtml}
                </div>
            </div>

            <div class="pt-4 flex flex-wrap justify-end gap-2.5" style="border-top: 1px solid var(--border);">
                ${(item.state === 'draft' || item.state === 'awaiting_second_approval') ? `
                    ${isRequester ? `
                        <div class="w-full p-3 rounded-lg text-[13px]" style="background-color: var(--warning-soft); color: var(--warning-text); border: 1px solid var(--warning-border);">
                            Bạn là người tạo yêu cầu này. Cần một quản trị viên khác phê duyệt để đảm bảo quy trình khách quan.
                        </div>
                    ` : `
                        ${hasApproved ? `
                            <div class="w-full p-3 rounded-lg text-[13px]" style="background-color: var(--accent-soft); color: var(--accent-text);">
                                Bạn đã phê duyệt yêu cầu này.
                            </div>
                        ` : `
                            <button onclick="rejectPARequest('${escapeHTML(item.id)}')" class="btn-danger-soft h-9 px-4 text-sm">Từ chối</button>
                            <button onclick="approvePARequest('${escapeHTML(item.id)}')" class="btn-primary h-9 px-5 text-sm">Phê duyệt</button>
                        `}
                    `}
                ` : ''}

                ${item.state === 'approved' ? `
                    <button onclick="executePARequest('${escapeHTML(item.id)}')" class="btn-primary h-9 px-5 text-sm">Thực thi hành động</button>
                ` : ''}

                ${item.state === 'executed' ? `
                    <div class="w-full p-3.5 rounded-lg text-[13px]" style="background-color: var(--accent-soft); color: var(--accent-text);">
                        <p class="font-medium">Đã thực thi thành công</p>
                        <p class="mt-0.5" style="color: var(--text-secondary);">Ghi chú: ${escapeHTML(item.execution_note || 'N/A')}</p>
                        <p class="mt-0.5 tabular-nums" style="color: var(--text-muted);">Thời điểm: ${new Date(item.executed_at).toLocaleString('vi-VN')}</p>
                    </div>
                ` : ''}
            </div>
        `;
    } catch (e) {
        content.innerHTML = `<div class="p-6 text-sm font-medium text-center" style="color: var(--danger);">Lỗi tải chi tiết: ${escapeHTML(e.message)}</div>`;
    }
};

window.closePADetailModal = () => {
    document.getElementById('pa-detail-modal').classList.add('hidden');
};

window.approvePARequest = async (id) => {
    const comment = prompt('Nhập ý kiến phê duyệt (Không bắt buộc):');
    if (comment === null) return;

    try {
        const data = await api.apiApprovePrivilegedAction(id, comment);
        alert('Đã phê duyệt thành công! Trạng thái hiện tại: ' + (ACTION_TYPE_MAP[data] || data));
        closePADetailModal();
        window.fetchPrivilegedActions(paPage);
    } catch (e) {
        alert('Lỗi phê duyệt: ' + e.message);
    }
};

window.rejectPARequest = async (id) => {
    const reason = prompt('Nhập lý do từ chối (Bắt buộc):');
    if (!reason) return;

    try {
        const { data: { session } } = await db.auth.getSession();
        const currentEmail = session?.user?.email || 'Admin';

        const rejectionNote = `Bị từ chối bởi ${currentEmail}. Lý do: ${reason}`;
        await api.apiRejectPrivilegedAction(id, rejectionNote);

        alert('Đã từ chối yêu cầu này!');
        closePADetailModal();
        window.fetchPrivilegedActions(paPage);
    } catch (e) {
        alert('Lỗi: ' + e.message);
    }
};

window.executePARequest = async (id) => {
    const item = privilegedActions.find(a => a.id === id);
    if (!item) return;

    if (!confirm('Bạn chắc chắn muốn thực thi hành động này trực tiếp lên hệ thống?')) return;

    try {
        const { data: { session } } = await db.auth.getSession();
        const executorEmail = session?.user?.email || 'Admin';

        await api.apiExecuteAction(item.action_type, item.payload);

        const executionNote = `Thực thi thành công bởi ${executorEmail}`;
        await api.apiMarkActionExecuted(id, executionNote);

        alert('Thực thi hành động thành công!');
        closePADetailModal();
        window.fetchPrivilegedActions(paPage);
    } catch (e) {
        alert('Lỗi thực thi: ' + e.message);
    }
};

window.openCreatePAModal = async () => {
    document.getElementById('create-pa-form').reset();
    document.getElementById('create-pa-payload-inputs').innerHTML = '';
    document.getElementById('create-pa-modal').classList.remove('hidden');
};

window.closeCreatePAModal = () => {
    document.getElementById('create-pa-modal').classList.add('hidden');
};

window.handlePATypeChange = async () => {
    const type = document.getElementById('create-pa-type').value;
    const container = document.getElementById('create-pa-payload-inputs');
    container.innerHTML = '<p class="text-xs text-slate-400 font-medium">Đang tải dữ liệu cấu hình...</p>';

    try {
        if (type === 'promote_user_admin' || type === 'demote_admin') {
            const users = await api.apiFetchUsers(1, 1000, null);
            const targetRole = type === 'promote_user_admin' ? 'user' : 'admin';
            const targets = users.filter(u => u.role === targetRole);

            if (!targets || targets.length === 0) {
                container.innerHTML = `<p class="text-xs text-rose-500 font-medium">Không tìm thấy ${targetRole} nào để thao tác.</p>`;
                return;
            }

            let options = targets.map(u => `<option value="${u.id}">${escapeHTML(u.display_name || u.email || u.id)}</option>`).join('');
            container.innerHTML = `
                <div>
                    <label for="pa-input-user" class="block text-[13px] font-medium mb-1.5" style="color: var(--text-primary);">Chọn người dùng</label>
                    <select id="pa-input-user" required class="field-input h-9 px-3">
                        ${options}
                    </select>
                </div>
            `;
        } else if (type === 'toggle_kill_switch') {
            container.innerHTML = `
                <div>
                    <label for="pa-input-killswitch" class="block text-[13px] font-medium mb-1.5" style="color: var(--text-primary);">Trạng thái Kill Switch</label>
                    <select id="pa-input-killswitch" required class="field-input h-9 px-3">
                        <option value="true">Bật (chặn toàn bộ API ghi của người dùng)</option>
                        <option value="false">Tắt (hoạt động bình thường)</option>
                    </select>
                </div>
            `;
        } else if (type === 'delete_collection_point') {
            const { data: points } = await db.from('collection_points').select('id, name');
            if (!points || points.length === 0) {
                container.innerHTML = '<p class="text-[13px]" style="color: var(--danger);">Không tìm thấy điểm thu gom nào.</p>';
                return;
            }
            let options = points.map(p => `<option value="${p.id}">${escapeHTML(p.name)}</option>`).join('');
            container.innerHTML = `
                <div>
                    <label for="pa-input-point" class="block text-[13px] font-medium mb-1.5" style="color: var(--text-primary);">Chọn điểm thu gom cần xóa</label>
                    <select id="pa-input-point" required class="field-input h-9 px-3">
                        ${options}
                    </select>
                </div>
            `;
        } else {
            container.innerHTML = '';
        }
    } catch (e) {
        container.innerHTML = `<p class="text-xs text-rose-500 font-medium">Lỗi tải dữ liệu: ${escapeHTML(e.message)}</p>`;
    }
};

window.submitCreatePARequest = async () => {
    const type = document.getElementById('create-pa-type').value;
    const reason = document.getElementById('create-pa-reason').value.trim();
    const btn = document.getElementById('btn-submit-pa-request');

    if (!type || !reason) return alert('Vui lòng điền đầy đủ thông tin!');

    let payload = {};
    if (type === 'promote_user_admin' || type === 'demote_admin') {
        const select = document.getElementById('pa-input-user');
        const opt = select.options[select.selectedIndex];
        payload = { user_id: select.value, name: opt.text };
    } else if (type === 'toggle_kill_switch') {
        const val = document.getElementById('pa-input-killswitch').value === 'true';
        payload = { kill_switch: val };
    } else if (type === 'delete_collection_point') {
        const select = document.getElementById('pa-input-point');
        const opt = select.options[select.selectedIndex];
        payload = { point_id: select.value, name: opt.text };
    }

    btn.disabled = true;
    btn.innerText = 'Đang gửi...';

    try {
        const { data: { session } } = await db.auth.getSession();
        const currentUserId = session?.user?.id;

        await api.apiInsertPrivilegedAction({
            actionType: type,
            payload: payload,
            requesterId: currentUserId,
            reason: reason
        });

        alert('Đã gửi yêu cầu phê duyệt thành công!');
        closeCreatePAModal();
        window.fetchPrivilegedActions(1);
    } catch (e) {
        alert('Lỗi gửi yêu cầu: ' + e.message);
    } finally {
        btn.disabled = false;
        btn.innerText = 'Gửi yêu cầu duyệt';
    }
};

// -------------------------------------------------------------
// TAB 4: SYSTEM CONFIG (SYSTEM SETTINGS)
// -------------------------------------------------------------
window.fetchSystemSettings = async () => {
    const container = document.getElementById('settings-form-container');
    const loader = document.getElementById('loader-settings');
    const statusBadge = document.getElementById('settings-status-badge');

    container.classList.add('hidden');
    loader.classList.remove('hidden');

    try {
        const data = await api.apiFetchSystemSettings();

        loader.classList.add('hidden');
        container.classList.remove('hidden');

        const maintenance = data.find(s => s.key === 'maintenance')?.value || { enabled: false, kill_switch: false, message: "" };
        const points = data.find(s => s.key === 'points')?.value || { scan_base: 10, game_correct: 5, streak_bonus_per: 1 };
        const gemini = data.find(s => s.key === 'gemini')?.value || { model: "gemini-4-hydrogen" };

        document.getElementById('setting-maint-enabled').checked = !!maintenance.enabled;
        document.getElementById('setting-maint-killswitch').checked = !!maintenance.kill_switch;
        document.getElementById('setting-maint-message').value = maintenance.message || '';

        document.getElementById('setting-points-base').value = points.scan_base || 10;
        document.getElementById('setting-points-correct').value = points.game_correct || 5;
        document.getElementById('setting-points-streak').value = points.streak_bonus_per || 1;

        document.getElementById('setting-gemini-model').value = gemini.model || 'gemini-4-hydrogen';

        const inputs = [
            'setting-maint-enabled', 'setting-maint-killswitch', 'setting-maint-message',
            'setting-points-base', 'setting-points-correct', 'setting-points-streak',
            'setting-gemini-model'
        ];

        if (currentUserRole !== 'super_admin') {
            inputs.forEach(id => document.getElementById(id).disabled = true);
            document.getElementById('settings-save-container').classList.add('hidden');
            statusBadge.innerHTML = '<span class="status-dot status-dot-warning">Chỉ xem (cần quyền Super Admin)</span>';
        } else {
            inputs.forEach(id => document.getElementById(id).disabled = false);
            document.getElementById('settings-save-container').classList.remove('hidden');
            statusBadge.innerHTML = '<span class="status-dot status-dot-success">Quyền chỉnh sửa Super Admin</span>';
        }
    } catch (e) {
        loader.classList.add('hidden');
        alert('Lỗi tải cấu hình: ' + e.message);
    }
};

window.saveSystemSettings = async () => {
    const btn = document.getElementById('btn-save-settings');
    btn.disabled = true;
    btn.innerText = 'Đang lưu...';

    try {
        const { data: { session } } = await db.auth.getSession();
        const userId = session?.user?.id;

        const maintenanceVal = {
            enabled: document.getElementById('setting-maint-enabled').checked,
            kill_switch: document.getElementById('setting-maint-killswitch').checked,
            message: document.getElementById('setting-maint-message').value.trim()
        };

        const pointsVal = {
            scan_base: parseInt(document.getElementById('setting-points-base').value) || 10,
            game_correct: parseInt(document.getElementById('setting-points-correct').value) || 5,
            streak_bonus_per: parseInt(document.getElementById('setting-points-streak').value) || 1
        };

        const rawGeminiModel = document.getElementById('setting-gemini-model').value || '';
        const cleanGeminiModel = rawGeminiModel
            .replace(/[\(\)\{\}\[\]"'`,;\s]+/g, '')
            .replace(/^models\/+/, '');
        const geminiVal = {
            model: /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}$/.test(cleanGeminiModel)
                ? cleanGeminiModel
                : 'gemini-4-hydrogen'
        };
        document.getElementById('setting-gemini-model').value = geminiVal.model;

        await api.apiSaveSystemSettings({
            maintenanceVal,
            pointsVal,
            geminiVal,
            userId
        });

        alert('Lưu cấu hình hệ thống thành công!');
    } catch (e) {
        alert('Lỗi: ' + e.message);
    } finally {
        btn.disabled = false;
        btn.innerText = 'Lưu cấu hình';
    }
};

// -------------------------------------------------------------
// TAB 5: COLLECTION POINTS MANAGEMENT
// -------------------------------------------------------------
let cpPage = 1;
const CP_LIMIT = 12;
let allCollectionPoints = [];

const POINT_TYPE_MAP = {
    'recycle': { label: 'Tái chế', dotClass: 'status-dot-success' },
    'organic': { label: 'Hữu cơ', dotClass: 'status-dot-success' },
    'hazardous': { label: 'Nguy hại', dotClass: 'status-dot-danger' },
    'general': { label: 'Rác chung', dotClass: 'status-dot-neutral' },
    'ewaste': { label: 'Rác điện tử', dotClass: 'status-dot-warning' },
};

function getCPTypeBadge(type) {
    const info = POINT_TYPE_MAP[type] || POINT_TYPE_MAP['general'];
    return `<span class="status-dot ${info.dotClass}">${info.label}</span>`;
}

function updateCPPagination(total) {
    const btnPrev = document.getElementById('btn-cp-prev');
    const btnNext = document.getElementById('btn-cp-next');
    const info = document.getElementById('cp-page-info');

    const start = (cpPage - 1) * CP_LIMIT + 1;
    const end = Math.min(cpPage * CP_LIMIT, total);

    if (total === 0) {
        info.innerText = 'Không có dữ liệu';
        btnPrev.disabled = true;
        btnNext.disabled = true;
    } else {
        info.innerText = `Hiển thị ${start}-${end} trên ${total}`;
        btnPrev.disabled = cpPage === 1;
        btnNext.disabled = end >= total;
    }
}

window.fetchCollectionPoints = async (page = 1) => {
    cpPage = page;
    const grid = document.getElementById('grid-collection-points');
    const loader = document.getElementById('loader-collection-points');
    const verifiedFilter = document.getElementById('filter-cp-verified').value;

    grid.innerHTML = '';
    loader.classList.remove('hidden');

    const fromIndex = (cpPage - 1) * CP_LIMIT;
    const toIndex = fromIndex + CP_LIMIT - 1;

    try {
        const [pointsRes, profiles] = await Promise.all([
            api.apiFetchCollectionPoints(
                verifiedFilter === '' ? null : verifiedFilter,
                fromIndex,
                toIndex
            ),
            api.apiFetchAllProfiles().catch(() => [])
        ]);

        const profilesMap = {};
        if (Array.isArray(profiles)) {
            profiles.forEach(p => profilesMap[p.id] = p.display_name || p.id);
        }

        const { data, count } = pointsRes;
        loader.classList.add('hidden');
        allCollectionPoints = (data || []).map(pt => ({
            ...pt,
            contributor_name: pt.created_by ? (profilesMap[pt.created_by] || 'Cộng đồng') : 'Hệ thống'
        }));

        if (allCollectionPoints.length === 0) {
            grid.innerHTML = `<div class="col-span-full py-16 text-center text-sm" style="color: var(--text-muted);">Không có điểm thu gom nào.</div>`;
            updateCPPagination(0);
            return;
        }

        allCollectionPoints.forEach(point => {
            const card = document.createElement('div');
            card.className = 'surface-card-interactive rounded-xl overflow-hidden flex flex-col';

            const verifiedStatus = point.is_verified
                ? '<span class="status-dot status-dot-success">Đã duyệt</span>'
                : '<span class="status-dot status-dot-warning">Chờ duyệt</span>';

            const contributorName = point.contributor_name;
            const createdDate = point.created_at ? new Date(point.created_at).toLocaleDateString('vi-VN') : 'N/A';

            card.innerHTML = `
                <div class="aspect-[16/10] relative overflow-hidden" style="background-color: var(--bg-subtle); border-bottom: 1px solid var(--border);">
                    ${point.image_url
                        ? `<img src="${escapeHTML(point.image_url)}" alt="${escapeHTML(point.name || 'Điểm thu gom')}" class="w-full h-full object-cover" onerror="this.parentElement.innerHTML='<div class=\\'w-full h-full flex items-center justify-center text-[13px]\\' style=\\'color: var(--text-muted);\\'>Không có ảnh</div>'">`
                        : '<div class="w-full h-full flex items-center justify-center text-[13px]" style="color: var(--text-muted);">Không có ảnh</div>'
                    }
                </div>
                <div class="p-4 flex-1 flex flex-col justify-between gap-4">
                    <div>
                        <div class="flex items-center justify-between gap-2 mb-1.5">
                            ${getCPTypeBadge(point.point_type)}
                            ${verifiedStatus}
                        </div>
                        <h3 class="font-semibold text-[15px] truncate" style="color: var(--text-primary);">${escapeHTML(point.name || 'Điểm chưa đặt tên')}</h3>
                        <p class="text-[13px] mt-1 line-clamp-2" style="color: var(--text-secondary);">${escapeHTML(point.address || 'Chưa có địa chỉ')}</p>
                    </div>
                    <div class="pt-3 space-y-3" style="border-top: 1px solid var(--border);">
                        <div class="flex items-center justify-between text-[13px]" style="color: var(--text-muted);">
                            <span class="truncate max-w-[160px]">${escapeHTML(contributorName)}</span>
                            <span class="tabular-nums shrink-0">${createdDate}</span>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="showCPDetail('${escapeHTML(point.id)}')" class="btn-secondary flex-1 h-8 text-[13px]">Chi tiết</button>
                            ${!point.is_verified ? `
                                <button onclick="approveCPDirect('${escapeHTML(point.id)}')" class="btn-primary h-8 px-3 text-[13px]" title="Duyệt nhanh">Duyệt</button>
                                <button onclick="rejectCPDirect('${escapeHTML(point.id)}')" class="btn-danger-soft h-8 px-2.5 text-[13px]" title="Từ chối">Xóa</button>
                            ` : ''}
                        </div>
                    </div>
                </div>
            `;
            grid.appendChild(card);
        });

        updateCPPagination(count || allCollectionPoints.length);
    } catch (e) {
        loader.classList.add('hidden');
        grid.innerHTML = `<div class="col-span-full p-4 rounded-xl text-sm font-medium" style="background-color: var(--danger-soft); border: 1px solid var(--danger-border); color: var(--danger);">Lỗi: ${escapeHTML(e.message || 'Không xác định')}</div>`;
    }
};

window.changeCPPage = (delta) => {
    window.fetchCollectionPoints(cpPage + delta);
};

window.showCPDetail = (id) => {
    const point = allCollectionPoints.find(p => p.id === id);
    if (!point) return;

    const content = document.getElementById('cp-detail-content');
    const contributorName = point.contributor_name || (point.created_by ? 'Cộng đồng' : 'Hệ thống');
    const createdDate = point.created_at ? new Date(point.created_at).toLocaleString('vi-VN') : 'N/A';

    content.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div class="rounded-lg overflow-hidden flex items-center justify-center min-h-[190px]" style="background-color: var(--bg-subtle); border: 1px solid var(--border);">
                ${point.image_url
                    ? `<img src="${escapeHTML(point.image_url)}" alt="${escapeHTML(point.name || 'Điểm thu gom')}" class="w-full h-full object-contain">`
                    : '<p class="p-8 text-center text-[13px]" style="color: var(--text-muted);">Không có ảnh</p>'
                }
            </div>
            <dl class="divide-y" style="border-color: var(--border);">
                <div class="pb-3">
                    <dt class="text-[13px]" style="color: var(--text-muted);">Tên điểm thu gom</dt>
                    <dd class="text-[15px] font-semibold mt-0.5" style="color: var(--text-primary);">${escapeHTML(point.name || 'Chưa đặt tên')}</dd>
                </div>
                <div class="py-3" style="border-color: var(--border);">
                    <dt class="text-[13px]" style="color: var(--text-muted);">Loại điểm</dt>
                    <dd class="mt-1">${getCPTypeBadge(point.point_type)}</dd>
                </div>
                <div class="pt-3" style="border-color: var(--border);">
                    <dt class="text-[13px]" style="color: var(--text-muted);">Trạng thái</dt>
                    <dd class="mt-1">
                        ${point.is_verified
                            ? '<span class="status-dot status-dot-success">Đã duyệt</span>'
                            : '<span class="status-dot status-dot-warning">Chờ duyệt</span>'
                        }
                    </dd>
                </div>
            </dl>
        </div>
        <div class="pt-4" style="border-top: 1px solid var(--border);">
            <p class="text-[13px] font-medium" style="color: var(--text-muted);">Địa chỉ</p>
            <p class="text-sm mt-1 leading-relaxed" style="color: var(--text-primary);">${escapeHTML(point.address || 'Chưa có địa chỉ')}</p>
        </div>
        ${point.description ? `
        <div class="pt-4" style="border-top: 1px solid var(--border);">
            <p class="text-[13px] font-medium" style="color: var(--text-muted);">Mô tả</p>
            <p class="text-sm mt-1 leading-relaxed" style="color: var(--text-secondary);">${escapeHTML(point.description)}</p>
        </div>
        ` : ''}
        <div class="pt-4 grid grid-cols-2 gap-4" style="border-top: 1px solid var(--border);">
            <div>
                <p class="text-[13px]" style="color: var(--text-muted);">Người đóng góp</p>
                <p class="text-sm font-medium mt-0.5 truncate" style="color: var(--text-primary);">${escapeHTML(contributorName)}</p>
            </div>
            <div>
                <p class="text-[13px]" style="color: var(--text-muted);">Ngày gửi</p>
                <p class="text-sm tabular-nums mt-0.5" style="color: var(--text-secondary);">${createdDate}</p>
            </div>
        </div>
        ${!point.is_verified ? `
        <div class="pt-4 flex justify-end gap-2.5" style="border-top: 1px solid var(--border);">
            <button onclick="rejectCPFromModal('${escapeHTML(point.id)}')" class="btn-danger-soft h-9 px-4 text-sm">Từ chối</button>
            <button onclick="approveCPFromModal('${escapeHTML(point.id)}')" class="btn-primary h-9 px-5 text-sm">Duyệt điểm thu gom</button>
        </div>
        ` : ''}
    `;

    document.getElementById('cp-detail-modal').classList.remove('hidden');
    document.getElementById('cp-detail-modal').classList.add('flex');
};

window.closeCPDetailModal = () => {
    document.getElementById('cp-detail-modal').classList.add('hidden');
    document.getElementById('cp-detail-modal').classList.remove('flex');
};

window.approveCPDirect = async (id) => {
    if (!confirm('Duyệt điểm thu gom này? Sau khi duyệt, điểm sẽ hiển thị trên bản đồ cho tất cả người dùng.')) return;
    try {
        await api.apiApproveCollectionPoint(id);
        alert('Đã duyệt thành công! Điểm thu gom sẽ hiển thị trên bản đồ.');
        window.fetchCollectionPoints(cpPage);
    } catch (e) {
        alert('Lỗi duyệt: ' + (e.message || 'Không xác định'));
    }
};

window.rejectCPDirect = async (id) => {
    if (!confirm('Từ chối và xóa điểm thu gom này? Hành động không thể hoàn tác.')) return;
    try {
        await api.apiRejectCollectionPoint(id);
        alert('Đã từ chối và xóa điểm thu gom.');
        window.fetchCollectionPoints(cpPage);
    } catch (e) {
        alert('Lỗi: ' + (e.message || 'Không xác định'));
    }
};

window.approveCPFromModal = async (id) => {
    await window.approveCPDirect(id);
    closeCPDetailModal();
};

window.rejectCPFromModal = async (id) => {
    await window.rejectCPDirect(id);
    closeCPDetailModal();
};

// -------------------------------------------------------------
// TAB 6: GAME QUESTIONS MANAGEMENT
// -------------------------------------------------------------
let qPage = 1;
const Q_LIMIT = 12;
let allGameQuestions = [];

function updateQPagination(total) {
    const btnPrev = document.getElementById('btn-q-prev');
    const btnNext = document.getElementById('btn-q-next');
    const info = document.getElementById('q-page-info');

    const start = (qPage - 1) * Q_LIMIT + 1;
    const end = Math.min(qPage * Q_LIMIT, total);

    if (total === 0) {
        if (info) info.innerText = 'Không có dữ liệu';
        if (btnPrev) btnPrev.disabled = true;
        if (btnNext) btnNext.disabled = true;
    } else {
        if (info) info.innerText = `Hiển thị ${start}-${end} trên ${total}`;
        if (btnPrev) btnPrev.disabled = qPage === 1;
        if (btnNext) btnNext.disabled = end >= total;
    }
}

window.changeQPage = (delta) => {
    window.fetchGameQuestions(qPage + delta);
};

const WASTE_GROUP_CONFIG = {
    1: { id: 1, code: 'recyclable', name: 'Rác tái chế', dotClass: 'status-dot-success' },
    2: { id: 2, code: 'organic', name: 'Rác hữu cơ', dotClass: 'status-dot-success' },
    3: { id: 3, code: 'hazardous', name: 'Rác nguy hại', dotClass: 'status-dot-danger' },
    4: { id: 4, code: 'trash', name: 'Không tái chế', dotClass: 'status-dot-warning' }
};

function resolveQuestionGroupId(q) {
    const dict = Array.isArray(q.waste_dictionary) 
        ? (q.waste_dictionary[0] || {}) 
        : (q.waste_dictionary || {});
    
    let raw = dict.waste_group_id ?? dict.waste_groups?.id ?? q.payload?.waste_group_id;
    if (raw !== undefined && raw !== null && raw !== '') {
        const num = parseInt(raw);
        if (!isNaN(num) && num >= 1 && num <= 4) return num;
    }

    const code = (dict.waste_groups?.code || q.payload?.correctCategory || q.payload?.category || '').toLowerCase();
    if (code === 'recyclable') return 1;
    if (code === 'organic') return 2;
    if (code === 'hazardous') return 3;
    if (code === 'trash') return 4;

    return 4;
}

window.fetchGameQuestions = async (page = 1) => {
    qPage = page;
    const grid = document.getElementById('grid-game-questions');
    const loader = document.getElementById('loader-game-questions');
    const statusFilter = document.getElementById('filter-q-status')?.value;
    const groupFilter = document.getElementById('filter-q-group')?.value;

    if (!grid) return;
    grid.innerHTML = '';
    if (loader) loader.classList.remove('hidden');

    const fromIndex = (qPage - 1) * Q_LIMIT;
    const toIndex = fromIndex + Q_LIMIT - 1;

    try {
        const { data, count } = await api.apiFetchGameQuestions(
            fromIndex,
            toIndex,
            statusFilter === '' ? null : statusFilter,
            groupFilter === '' ? null : groupFilter
        );
        if (loader) loader.classList.add('hidden');
        allGameQuestions = data || [];

        renderGameQuestions(allGameQuestions);
        updateQPagination(count || 0);
    } catch (e) {
        if (loader) loader.classList.add('hidden');
        console.error('Lỗi tải câu hỏi game:', e);
        grid.innerHTML = `<div class="col-span-full py-16 text-center text-rose-500 font-bold">Lỗi tải danh sách: ${escapeHTML(e.message)}</div>`;
        updateQPagination(0);
    }
};

function renderGameQuestions(questions) {
    const grid = document.getElementById('grid-game-questions');
    if (!grid) return;
    grid.innerHTML = '';

    if (!questions || questions.length === 0) {
        grid.innerHTML = `<div class="col-span-full py-16 text-center text-sm" style="color: var(--text-muted);">Chưa có câu hỏi nào trong hệ thống.</div>`;
        return;
    }

    questions.forEach(q => {
        const dict = Array.isArray(q.waste_dictionary)
            ? (q.waste_dictionary[0] || {})
            : (q.waste_dictionary || {});
        const groupId = resolveQuestionGroupId(q);
        const groupInfo = WASTE_GROUP_CONFIG[groupId] || WASTE_GROUP_CONFIG[4];
        const groupName = groupInfo.name;
        const name = dict.name_vi || q.payload?.name_vi || 'Chưa đặt tên';
        const imageUrl = dict.image_url || q.payload?.image_url || '';
        const funFact = dict.fun_fact || q.payload?.fun_fact || '';
        const isActive = q.is_active;
        const dictId = q.waste_dictionary_id || dict.id || '';

        const card = document.createElement('div');
        card.className = 'surface-card-interactive rounded-xl overflow-hidden flex flex-col';

        card.innerHTML = `
            <div onclick="window.openEditQuestionModal('${escapeHTML(q.id)}')"
                class="aspect-[16/10] relative overflow-hidden flex items-center justify-center cursor-pointer"
                style="background-color: var(--bg-subtle); border-bottom: 1px solid var(--border);"
                title="Nhấp để chỉnh sửa câu hỏi này">
                ${imageUrl ? `
                    <img src="${escapeHTML(imageUrl)}" alt="${escapeHTML(name)}"
                        class="w-full h-full object-cover"
                        onerror="this.onerror=null; this.parentElement.innerHTML='<span class=\\'text-[13px]\\' style=\\'color: var(--text-muted);\\'>Link ảnh lỗi</span>';">
                ` : `
                    <span class="text-[13px]" style="color: var(--text-muted);">Chưa có ảnh</span>
                `}
            </div>

            <div class="p-4 flex-1 flex flex-col justify-between gap-4">
                <div>
                    <div class="flex items-center justify-between gap-2 mb-1.5">
                        <span class="status-dot ${groupInfo.dotClass}">${escapeHTML(groupName)}</span>
                        <span class="text-[13px]" style="color: ${isActive ? 'var(--accent-text)' : 'var(--text-muted)'};">${isActive ? 'Đang bật' : 'Đã tắt'}</span>
                    </div>
                    <h3 onclick="window.openEditQuestionModal('${escapeHTML(q.id)}')"
                        class="text-[15px] font-semibold line-clamp-1 cursor-pointer"
                        style="color: var(--text-primary);"
                        title="${escapeHTML(name)}">
                        ${escapeHTML(name)}
                    </h3>
                    <p class="text-[13px] mt-1.5 line-clamp-2 min-h-[38px]" style="color: var(--text-secondary);">
                        ${funFact ? escapeHTML(funFact) : 'Chưa có mẹo kiến thức đi kèm.'}
                    </p>
                </div>

                <div class="pt-3 flex items-center justify-between gap-2" style="border-top: 1px solid var(--border);">
                    <button onclick="window.toggleQuestionActive('${escapeHTML(q.id)}', ${isActive})"
                        class="btn-secondary h-8 px-2.5 text-[13px]">
                        ${isActive ? 'Tạm tắt' : 'Kích hoạt'}
                    </button>

                    <div class="flex items-center gap-1.5">
                        <button onclick="window.openEditQuestionModal('${escapeHTML(q.id)}')"
                            class="btn-secondary h-8 px-3 text-[13px]">
                            Sửa
                        </button>
                        <button onclick="window.deleteGameQuestion('${escapeHTML(q.id)}', '${escapeHTML(dictId)}')"
                            class="btn-danger-soft h-8 px-2.5 text-[13px]">
                            Xóa
                        </button>
                    </div>
                </div>
            </div>
        `;
        grid.appendChild(card);
    });
}

window.filterQuestionsClient = () => {
    const search = (document.getElementById('filter-q-search')?.value || '').toLowerCase().trim();
    const group = document.getElementById('filter-q-group')?.value;

    const filtered = allGameQuestions.filter(q => {
        const dict = Array.isArray(q.waste_dictionary) 
            ? (q.waste_dictionary[0] || {}) 
            : (q.waste_dictionary || {});
        const name = (dict.name_vi || q.payload?.name_vi || '').toLowerCase();
        const groupId = resolveQuestionGroupId(q);

        const matchSearch = !search || name.includes(search);
        const matchGroup = !group || String(groupId) === String(group);
        return matchSearch && matchGroup;
    });

    renderGameQuestions(filtered);
};

window.updateQuestionImagePreview = (url) => {
    const box = document.getElementById('question-preview-box');
    if (!box) return;
    if (!url || !url.trim()) {
        box.innerHTML = '<span class="text-[13px]" style="color: var(--text-muted);">Xem trước ảnh hiển thị tại đây</span>';
        return;
    }
    box.innerHTML = `
        <img src="${escapeHTML(url.trim())}" alt="Xem trước" class="h-full w-full object-contain p-2"
            onerror="this.onerror=null; this.parentElement.innerHTML='<span class=\\'text-[13px]\\' style=\\'color: var(--danger);\\'>URL ảnh không tải được hoặc không hợp lệ</span>';">
    `;
};

window.openCreateQuestionModal = () => {
    document.getElementById('question-modal-title').innerText = 'Thêm câu hỏi vào Quiz';
    document.getElementById('question-id').value = '';
    document.getElementById('question-dict-id').value = '';
    document.getElementById('question-name').value = '';
    document.getElementById('question-group').value = '';
    document.getElementById('question-image-url').value = '';
    document.getElementById('question-funfact').value = '';
    document.getElementById('question-is-active').checked = true;

    const saveBtn = document.getElementById('btn-save-question');
    if (saveBtn) saveBtn.innerText = 'Lưu câu hỏi';

    window.updateQuestionImagePreview('');

    const modal = document.getElementById('question-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
};

window.openEditQuestionModal = (id) => {
    const q = allGameQuestions.find(item => item.id === id);
    if (!q) return;

    const dict = Array.isArray(q.waste_dictionary)
        ? (q.waste_dictionary[0] || {})
        : (q.waste_dictionary || {});

    document.getElementById('question-modal-title').innerText = 'Chỉnh sửa câu hỏi Quiz';
    document.getElementById('question-id').value = q.id;
    document.getElementById('question-dict-id').value = q.waste_dictionary_id || dict.id || '';
    document.getElementById('question-name').value = dict.name_vi || q.payload?.name_vi || '';

    const groupId = resolveQuestionGroupId(q);
    document.getElementById('question-group').value = String(groupId);

    const imgUrl = dict.image_url || q.payload?.image_url || '';
    document.getElementById('question-image-url').value = imgUrl;
    document.getElementById('question-funfact').value = dict.fun_fact || q.payload?.fun_fact || '';
    document.getElementById('question-is-active').checked = !!q.is_active;

    const saveBtn = document.getElementById('btn-save-question');
    if (saveBtn) saveBtn.innerText = 'Cập nhật thay đổi';

    window.updateQuestionImagePreview(imgUrl);

    const modal = document.getElementById('question-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
};

window.closeQuestionModal = () => {
    const modal = document.getElementById('question-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
};

window.submitQuestionForm = async () => {
    const btn = document.getElementById('btn-save-question');
    const qId = document.getElementById('question-id').value;
    const dictId = document.getElementById('question-dict-id').value;
    const nameVi = document.getElementById('question-name').value.trim();
    const groupId = document.getElementById('question-group').value;
    const imageUrl = document.getElementById('question-image-url').value.trim();
    const funFact = document.getElementById('question-funfact').value.trim();
    const isActive = document.getElementById('question-is-active').checked;

    if (!nameVi || !groupId || !imageUrl) {
        return alert('Vui lòng nhập tên vật phẩm, chọn nhóm phân loại và dán URL hình ảnh!');
    }

    btn.disabled = true;
    const originalText = btn.innerText;
    btn.innerText = 'Đang xử lý...';

    try {
        if (qId) {
            // Update
            await api.apiUpdateGameQuestion({
                questionId: qId,
                dictId,
                nameVi,
                groupId,
                imageUrl,
                funFact,
                isActive
            });
            alert('Cập nhật câu hỏi thành công!');
        } else {
            // Insert new
            let slug = slugify(nameVi);
            slug += '-' + generateSecureRandomString(4);

            const { data: { session } } = await db.auth.getSession();
            const userId = session?.user?.id;

            await api.apiInsertGameQuestion({
                slug,
                nameVi,
                groupId,
                imageUrl,
                funFact,
                isActive,
                userId
            });
            alert('Thêm câu hỏi mới vào Game thành công!');
        }

        window.closeQuestionModal();
        window.fetchGameQuestions(qPage);
    } catch (e) {
        console.error(e);
        alert('Lỗi lưu câu hỏi: ' + (e.message || 'Không xác định'));
    } finally {
        btn.disabled = false;
        btn.innerText = originalText;
    }
};

window.toggleQuestionActive = async (id, currentActive) => {
    try {
        await api.apiToggleGameQuestionActive(id, !currentActive);
        window.fetchGameQuestions(qPage);
    } catch (e) {
        alert('Lỗi đổi trạng thái: ' + (e.message || 'Không xác định'));
    }
};

window.deleteGameQuestion = async (id, dictId) => {
    if (!confirm('Bạn có chắc muốn xóa câu hỏi này khỏi Game? Thao tác này không thể hoàn tác.')) return;
    try {
        await api.apiDeleteGameQuestion(id, dictId);
        alert('Đã xóa câu hỏi thành công!');
        window.fetchGameQuestions(qPage);
    } catch (e) {
        alert('Lỗi xóa câu hỏi: ' + (e.message || 'Không xác định'));
    }
};

// -------------------------------------------------------------
// TAB 0: SYSTEM ANALYTICS
// -------------------------------------------------------------
function buildDailySeries(items, days = 14) {
    const counts = {};
    const labels = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = days - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        counts[key] = 0;
        labels.push({
            key,
            short: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
        });
    }

    (items || []).forEach(item => {
        if (!item.created_at) return;
        const key = new Date(item.created_at).toISOString().slice(0, 10);
        if (key in counts) counts[key] += 1;
    });

    return labels.map(l => ({ ...l, count: counts[l.key] }));
}

function renderMiniBarChart(series) {
    const maxVal = Math.max(1, ...series.map(s => s.count));
    const width = 560;
    const height = 148;
    const padBottom = 24;
    const padTop = 12;
    const chartH = height - padBottom - padTop;
    const step = width / series.length;
    const barW = Math.max(12, Math.floor(step * 0.56));

    const bars = series.map((pt, idx) => {
        const h = pt.count > 0 ? Math.max(4, Math.round((pt.count / maxVal) * chartH)) : 2;
        const x = Math.round(idx * step + (step - barW) / 2);
        const y = padTop + (chartH - h);
        const fill = pt.count > 0 ? 'var(--accent)' : 'var(--border)';
        const showLabel = idx === 0 || idx === 4 || idx === 9 || idx === series.length - 1;
        return `
            <g>
                <title>${pt.short}: ${pt.count} báo cáo</title>
                <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="3" fill="${fill}" opacity="${pt.count > 0 ? '0.9' : '0.7'}"></rect>
                ${showLabel ? `<text x="${x + barW / 2}" y="${height - 6}" text-anchor="middle" font-size="11" fill="var(--text-muted)">${pt.short}</text>` : ''}
            </g>
        `;
    }).join('');

    return `
        <svg viewBox="0 0 ${width} ${height}" class="w-full h-auto block" role="img" aria-label="Biểu đồ báo cáo rác 14 ngày gần nhất">
            <line x1="0" y1="${padTop + chartH}" x2="${width}" y2="${padTop + chartH}" stroke="var(--border)" stroke-width="1"></line>
            ${bars}
        </svg>
    `;
}

function formatPct(part, total) {
    if (!total) return '0%';
    return `${Math.round((part / total) * 100)}%`;
}

window.fetchSystemAnalytics = async () => {
    const container = document.getElementById('analytics-content');
    const loader = document.getElementById('loader-analytics');
    const updatedEl = document.getElementById('analytics-updated-at');
    if (!container) return;

    container.classList.add('hidden');
    if (loader) loader.classList.remove('hidden');

    try {
        const data = await api.apiFetchSystemAnalytics();
        if (loader) loader.classList.add('hidden');
        container.classList.remove('hidden');

        // 1. Users metrics
        const totalUsers = data.profiles.length;
        const lockedUsers = data.profiles.filter(p => p.is_locked).length;
        const activeUsers = totalUsers - lockedUsers;
        const superAdminCount = data.profiles.filter(p => p.role === 'super_admin').length;
        const adminCount = data.profiles.filter(p => p.role === 'admin').length;
        const regularUserCount = totalUsers - superAdminCount - adminCount;

        // 2. Submissions metrics
        const totalSubs = data.submissions.length;
        const pendingSubs = data.submissions.filter(s => s.status === 'pending_review').length;
        const approvedSubs = data.submissions.filter(s => s.status === 'approved').length;
        const rejectedSubs = data.submissions.filter(s => s.status === 'rejected').length;
        const reviewedSubs = approvedSubs + rejectedSubs;
        const confItems = data.submissions.filter(s => typeof s.tflite_confidence === 'number');
        const avgConfidence = confItems.length > 0
            ? `${((confItems.reduce((acc, s) => acc + s.tflite_confidence, 0) / confItems.length) * 100).toFixed(1)}%`
            : 'Chưa có';
        const dailySeries = buildDailySeries(data.submissions, 14);
        const last14Total = dailySeries.reduce((acc, d) => acc + d.count, 0);

        // 3. Collection points metrics
        const totalCP = data.collectionPoints.length;
        const verifiedCP = data.collectionPoints.filter(c => c.is_verified).length;
        const pendingCP = totalCP - verifiedCP;

        // 4. Dictionary & Quiz questions metrics
        const totalDict = data.dictionary.length;
        const totalQ = data.gameQuestions.length;
        const activeQ = data.gameQuestions.filter(q => q.is_active).length;
        const inactiveQ = totalQ - activeQ;

        // 5. Privileged actions metrics
        const totalPA = data.privilegedActions.length;
        const pendingPA = data.privilegedActions.filter(a => a.state === 'draft' || a.state === 'awaiting_second_approval').length;
        const readyPA = data.privilegedActions.filter(a => a.state === 'approved').length;
        const executedPA = data.privilegedActions.filter(a => a.state === 'executed').length;

        // 6. Operational settings
        const maint = data.settings.find(s => s.key === 'maintenance')?.value || {};
        const gemini = data.settings.find(s => s.key === 'gemini')?.value || {};
        const geminiModel = gemini.model || 'gemini-4-hydrogen';

        // 7. Waste group distribution across dictionary
        const groupCounts = { 1: 0, 2: 0, 3: 0, 4: 0 };
        data.dictionary.forEach(d => {
            const g = parseInt(d.waste_group_id);
            if (g >= 1 && g <= 4) groupCounts[g] += 1;
        });

        const groupRows = [1, 2, 3, 4].map(id => {
            const cfg = WASTE_GROUP_CONFIG[id];
            const count = groupCounts[id];
            const pct = totalDict > 0 ? Math.round((count / totalDict) * 100) : 0;
            return `
                <div class="space-y-1.5">
                    <div class="flex items-center justify-between text-[13px]">
                        <span class="status-dot ${cfg.dotClass}">${cfg.name}</span>
                        <span class="tabular-nums font-medium" style="color: var(--text-primary);">${count} <span style="color: var(--text-muted); font-weight: 400;">(${pct}%)</span></span>
                    </div>
                    <div class="h-1.5 w-full rounded-full overflow-hidden" style="background-color: var(--bg-subtle);">
                        <div class="h-full rounded-full" style="width: ${pct}%; background-color: var(--accent);"></div>
                    </div>
                </div>
            `;
        }).join('');

        // Module summary table rows
        const moduleRows = [
            {
                name: 'Người dùng',
                total: totalUsers,
                done: activeUsers,
                pending: lockedUsers,
                note: `${superAdminCount} Super Admin, ${adminCount} Admin, ${regularUserCount} User`,
                rate: formatPct(activeUsers, totalUsers)
            },
            {
                name: 'Báo cáo phân loại rác',
                total: totalSubs,
                done: approvedSubs,
                pending: pendingSubs,
                note: `${rejectedSubs} từ chối · Độ tin cậy TB ${avgConfidence}`,
                rate: formatPct(reviewedSubs, totalSubs)
            },
            {
                name: 'Điểm thu gom cộng đồng',
                total: totalCP,
                done: verifiedCP,
                pending: pendingCP,
                note: `${verifiedCP} hiển thị trên bản đồ`,
                rate: formatPct(verifiedCP, totalCP)
            },
            {
                name: 'Bộ câu hỏi Quiz',
                total: totalQ,
                done: activeQ,
                pending: inactiveQ,
                note: `${totalDict} mục trong từ điển rác`,
                rate: formatPct(activeQ, totalQ)
            },
            {
                name: 'Phê duyệt đặc quyền',
                total: totalPA,
                done: executedPA,
                pending: pendingPA + readyPA,
                note: `${readyPA} chờ thực thi`,
                rate: formatPct(executedPA, totalPA)
            }
        ];

        const tableHtml = moduleRows.map((row, i) => `
            <tr style="${i < moduleRows.length - 1 ? 'border-bottom: 1px solid var(--border);' : ''}">
                <td class="py-3 px-4">
                    <p class="text-sm font-medium" style="color: var(--text-primary);">${row.name}</p>
                    <p class="text-[13px] mt-0.5" style="color: var(--text-muted);">${row.note}</p>
                </td>
                <td class="py-3 px-4 text-right text-sm font-medium tabular-nums" style="color: var(--text-primary);">${row.total}</td>
                <td class="py-3 px-4 text-right text-sm tabular-nums" style="color: var(--accent-text);">${row.done}</td>
                <td class="py-3 px-4 text-right text-sm tabular-nums" style="color: ${row.pending > 0 ? 'var(--warning-text)' : 'var(--text-muted)'};">${row.pending}</td>
                <td class="py-3 px-4 text-right text-[13px] font-medium tabular-nums" style="color: var(--text-secondary);">${row.rate}</td>
            </tr>
        `).join('');

        container.innerHTML = `
            <!-- Key Metrics Strip -->
            <div class="surface-card rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x" style="border-color: var(--border);">
                <div class="p-5" style="border-color: var(--border);">
                    <p class="text-[13px]" style="color: var(--text-muted);">Tổng người dùng</p>
                    <p class="text-2xl font-semibold tabular-nums mt-1.5" style="color: var(--text-primary);">${totalUsers}</p>
                    <p class="text-[13px] tabular-nums mt-1" style="color: var(--text-secondary);">${activeUsers} hoạt động · ${lockedUsers} bị khóa</p>
                </div>
                <div class="p-5" style="border-color: var(--border);">
                    <p class="text-[13px]" style="color: var(--text-muted);">Báo cáo phân loại</p>
                    <p class="text-2xl font-semibold tabular-nums mt-1.5" style="color: var(--text-primary);">${totalSubs}</p>
                    <p class="text-[13px] tabular-nums mt-1" style="color: var(--text-secondary);">${pendingSubs} chờ duyệt · ${approvedSubs} đã duyệt</p>
                </div>
                <div class="p-5" style="border-color: var(--border);">
                    <p class="text-[13px]" style="color: var(--text-muted);">Điểm thu gom</p>
                    <p class="text-2xl font-semibold tabular-nums mt-1.5" style="color: var(--text-primary);">${totalCP}</p>
                    <p class="text-[13px] tabular-nums mt-1" style="color: var(--text-secondary);">${verifiedCP} đã duyệt · ${pendingCP} chờ duyệt</p>
                </div>
                <div class="p-5" style="border-color: var(--border);">
                    <p class="text-[13px]" style="color: var(--text-muted);">Câu hỏi Quiz</p>
                    <p class="text-2xl font-semibold tabular-nums mt-1.5" style="color: var(--text-primary);">${totalQ}</p>
                    <p class="text-[13px] tabular-nums mt-1" style="color: var(--text-secondary);">${activeQ} đang bật · ${totalDict} mục từ điển</p>
                </div>
            </div>

            <!-- Trend Chart & Operational Queue -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div class="lg:col-span-7 surface-card rounded-xl p-5 flex flex-col justify-between gap-4">
                    <div class="flex items-start justify-between gap-4">
                        <div>
                            <h3 class="text-[15px] font-semibold" style="color: var(--text-primary);">Báo cáo phân loại 14 ngày gần nhất</h3>
                            <p class="text-[13px] mt-0.5 tabular-nums" style="color: var(--text-secondary);">Tổng ${last14Total} lượt gửi trong 2 tuần · Độ tin cậy TFLite trung bình ${avgConfidence}</p>
                        </div>
                    </div>
                    <div class="pt-2">
                        ${renderMiniBarChart(dailySeries)}
                    </div>
                </div>

                <div class="lg:col-span-5 surface-card rounded-xl p-5 flex flex-col justify-between">
                    <div>
                        <h3 class="text-[15px] font-semibold" style="color: var(--text-primary);">Hàng đợi & trạng thái vận hành</h3>
                        <p class="text-[13px] mt-0.5" style="color: var(--text-secondary);">Các mục cần kiểm duyệt và cấu hình đang hoạt động.</p>

                        <div class="mt-4 divide-y" style="border-color: var(--border);">
                            <button onclick="switchTab('submissions')" class="w-full py-2.5 flex items-center justify-between text-left transition-colors duration-150" style="border-color: var(--border);">
                                <span class="text-sm" style="color: var(--text-primary);">Báo cáo rác chờ duyệt</span>
                                <span class="text-sm font-semibold tabular-nums" style="color: ${pendingSubs > 0 ? 'var(--warning-text)' : 'var(--text-muted)'};">${pendingSubs} →</span>
                            </button>
                            <button onclick="switchTab('collection_points')" class="w-full py-2.5 flex items-center justify-between text-left transition-colors duration-150" style="border-color: var(--border);">
                                <span class="text-sm" style="color: var(--text-primary);">Điểm thu gom chờ duyệt</span>
                                <span class="text-sm font-semibold tabular-nums" style="color: ${pendingCP > 0 ? 'var(--warning-text)' : 'var(--text-muted)'};">${pendingCP} →</span>
                            </button>
                            <button onclick="switchTab('privileged_actions')" class="w-full py-2.5 flex items-center justify-between text-left transition-colors duration-150" style="border-color: var(--border);">
                                <span class="text-sm" style="color: var(--text-primary);">Yêu cầu đặc quyền chờ xử lý</span>
                                <span class="text-sm font-semibold tabular-nums" style="color: ${(pendingPA + readyPA) > 0 ? 'var(--warning-text)' : 'var(--text-muted)'};">${pendingPA + readyPA} →</span>
                            </button>
                        </div>
                    </div>

                    <div class="mt-4 pt-3.5 space-y-2" style="border-top: 1px solid var(--border);">
                        <div class="flex items-center justify-between text-[13px]">
                            <span style="color: var(--text-muted);">Chế độ bảo trì</span>
                            <span class="status-dot ${maint.enabled ? 'status-dot-warning' : 'status-dot-success'}">${maint.enabled ? 'Đang bật' : 'Bình thường'}</span>
                        </div>
                        <div class="flex items-center justify-between text-[13px]">
                            <span style="color: var(--text-muted);">Kill Switch API</span>
                            <span class="status-dot ${maint.kill_switch ? 'status-dot-danger' : 'status-dot-success'}">${maint.kill_switch ? 'Đang kích hoạt' : 'Tắt'}</span>
                        </div>
                        <div class="flex items-center justify-between text-[13px]">
                            <span style="color: var(--text-muted);">Model Gemini</span>
                            <span class="font-medium tabular-nums" style="color: var(--text-primary);">${escapeHTML(geminiModel)}</span>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Detailed Breakdown Table & Waste Group Distribution -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div class="lg:col-span-4 surface-card rounded-xl p-5">
                    <h3 class="text-[15px] font-semibold" style="color: var(--text-primary);">Phân bổ từ điển theo nhóm rác</h3>
                    <p class="text-[13px] mt-0.5 tabular-nums" style="color: var(--text-secondary);">Tổng ${totalDict} vật phẩm đã chuẩn hóa.</p>
                    <div class="mt-5 space-y-4">
                        ${groupRows}
                    </div>
                </div>

                <div class="lg:col-span-8 surface-card rounded-xl overflow-hidden">
                    <div class="px-5 py-4" style="border-bottom: 1px solid var(--border);">
                        <h3 class="text-[15px] font-semibold" style="color: var(--text-primary);">Bảng phân tích chi tiết theo phân hệ</h3>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="w-full text-left border-collapse min-w-[540px]">
                            <thead>
                                <tr class="text-[13px] font-medium" style="background-color: var(--bg-subtle); color: var(--text-secondary); border-bottom: 1px solid var(--border);">
                                    <th class="py-2.5 px-4 font-medium">Phân hệ</th>
                                    <th class="py-2.5 px-4 font-medium text-right">Tổng</th>
                                    <th class="py-2.5 px-4 font-medium text-right">Hoạt động / Duyệt</th>
                                    <th class="py-2.5 px-4 font-medium text-right">Chờ / Tạm ẩn</th>
                                    <th class="py-2.5 px-4 font-medium text-right">Tỉ lệ</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${tableHtml}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        if (updatedEl) {
            updatedEl.innerText = `Cập nhật lúc ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
        }
    } catch (e) {
        if (loader) loader.classList.add('hidden');
        container.classList.remove('hidden');
        container.innerHTML = `<div class="p-4 rounded-xl text-sm font-medium" style="background-color: var(--danger-soft); border: 1px solid var(--danger-border); color: var(--danger);">Lỗi tải dữ liệu phân tích: ${escapeHTML(e.message)}</div>`;
    }
};

// -------------------------------------------------------------
// INITIALIZATION IIFE
// -------------------------------------------------------------
(async function init() {
    try {
        const { data: { session } } = await db.auth.getSession();
        if (!session) return window.location.replace('index.html');

        const user = await checkAdminPermissions(session.user);
        const emailEl = document.getElementById('admin-email');
        if (emailEl) emailEl.innerText = user.email;
        currentUserRole = user.role || 'admin';

        // Update dynamic role labels in sidebar header & account panel
        const roleDisplay = currentUserRole === 'super_admin' ? 'Super Admin' : 'Admin';
        const sidebarRoleEl = document.getElementById('sidebar-role-label');
        if (sidebarRoleEl) sidebarRoleEl.innerText = roleDisplay;

        const roleBadgeEl = document.getElementById('admin-role-badge');
        if (roleBadgeEl) {
            roleBadgeEl.innerText = roleDisplay;
            roleBadgeEl.className = currentUserRole === 'super_admin'
                ? 'role-tag role-tag-super'
                : 'role-tag role-tag-admin';
        }

        document.getElementById('auth-loader').classList.add('hidden');

        window.fetchWasteGroups();
        window.fetchSystemAnalytics();
    } catch (e) {
        alert('Phiên đăng nhập hết hạn hoặc lỗi: ' + e.message);
        window.location.replace('index.html');
    }
})();
