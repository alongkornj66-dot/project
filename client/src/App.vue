<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";

const API_BASE = `http://${window.location.hostname}:4000/api`;

const token = ref(localStorage.getItem("gymslot_token") || "");
const user = ref(JSON.parse(localStorage.getItem("gymslot_user") || "null"));
const authMode = ref("login");
const message = ref("");
const loading = ref(false);
const activeTab = ref("slots");
const selectedDate = ref(new Date().toISOString().slice(0, 10));
const slotForm = reactive({
  id: null,
  slot_date: new Date().toISOString().slice(0, 10),
  start_time: "08:00",
  end_time: "09:00",
  max_capacity: 20,
  status: "open"
});

const authForm = reactive({
  name: "",
  email: "",
  password: ""
});

const slots = ref([]);
const myBookings = ref([]);
const adminBookings = ref([]);
const dailyStats = ref(null);
const machineCatalog = ref([]);
const machinePickerOpen = ref(false);
const machinePickerMode = ref("create");
const machineTargetSlot = ref(null);
const machineTargetBooking = ref(null);
const machineOptions = ref([]);
const selectedMachineId = ref(null);
const catalogZoneFilter = ref("all");
const pickerZoneFilter = ref("all");
const pickerStatusFilter = ref("all");
const layoutZoneFilter = ref("all");
const layoutStatusFilter = ref("all");
const layoutSlotId = ref(null);
const layoutMachines = ref([]);
const catalogSearch = ref("");
const pickerSearch = ref("");
const layoutSearch = ref("");
const catalogMuscleFilter = ref("all");
const pickerMuscleFilter = ref("all");
const layoutMuscleFilter = ref("all");
const floorPlanRef = ref(null);
const dragMachineId = ref(null);
const dragOffset = ref({ x: 0, y: 0 });
const floorPlanPositions = ref({});
const floorPlanLocked = ref(true);
const snapSize = ref(4);
const floorPlanDirty = ref(false);
const floorPlanSaving = ref(false);
const permissionFlags = ref({
  manage_slots: false,
  manage_bookings: false,
  manage_floor_plan: false,
  view_admin_stats: false,
  manage_permissions: false,
  manage_users: false,
  view_audit_logs: false
});
const permissionMatrix = ref({});
const permissionsLoading = ref(false);
const permissionsSaving = ref(false);
const usersAdmin = ref([]);
const usersLoading = ref(false);
const auditLogs = ref([]);
const auditLogsLoading = ref(false);
const permissionVersions = ref([]);
const permissionNote = ref("");
const includeDeletedUsers = ref(false);
const userStats = ref({ totalBookings: 0, favoriteMachine: "None" });
const notifications = ref([]);
const unreadNotificationCount = computed(() => notifications.value.filter(n => !n.is_read).length);
const adminOverview = ref({ totalUsers: 0, activeBookings: 0, totalMachines: 0, checkInToday: 0 });
const showCheckInModal = ref(false);
const checkInTarget = ref(null);
const adminMachines = ref([]);
const machineStatusForm = reactive({ id: null, status: "active", maintenance_note: "" });
const profileForm = reactive({ name: "", password: "" });
const profileLoading = ref(false);
const bookingProcessing = ref(false);
const pollingInterval = ref(null);

const MACHINE_VISUALS = {
  "Treadmill X1": {
    image_url: "https://images.unsplash.com/photo-1576678927484-cc907957088c?auto=format&fit=crop&w=900&q=80",
    zone: "Cardio",
    layout_order: 1
  },
  "Elliptical Pro": {
    image_url: "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=900&q=80",
    zone: "Cardio",
    layout_order: 2
  },
  "Spin Bike Turbo": {
    image_url: "https://images.unsplash.com/photo-1599058917765-a780eda07a3e?auto=format&fit=crop&w=900&q=80",
    zone: "Cardio",
    layout_order: 3
  },
  "Rowing Machine R9": {
    image_url: "https://images.unsplash.com/photo-1549576490-b0b4831ef60a?auto=format&fit=crop&w=900&q=80",
    zone: "Cardio",
    layout_order: 4
  },
  "Smith Machine S2": {
    image_url: "https://images.unsplash.com/photo-1583454110551-21f2fa2afe61?auto=format&fit=crop&w=900&q=80",
    zone: "Strength",
    layout_order: 5
  },
  "Cable Crossover C1": {
    image_url: "https://images.unsplash.com/photo-1597076545399-91a3ff0e71b3?auto=format&fit=crop&w=900&q=80",
    zone: "Strength",
    layout_order: 6
  },
  "Leg Press Titan": {
    image_url: "https://images.unsplash.com/photo-1598266663439-2056e6900339?auto=format&fit=crop&w=900&q=80",
    zone: "Strength",
    layout_order: 7
  },
  "Lat Pulldown L8": {
    image_url: "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=900&q=80",
    zone: "Strength",
    layout_order: 8
  },
  "Chest Press CPX": {
    image_url: "https://images.unsplash.com/photo-1597452485669-2c7bb5fef90d?auto=format&fit=crop&w=900&q=80",
    zone: "Strength",
    layout_order: 9
  },
  "Functional Trainer F5": {
    image_url: "https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=900&q=80",
    zone: "Functional",
    layout_order: 10
  }
};

const isLoggedIn = computed(() => Boolean(token.value && user.value));
const isAdmin = computed(() => user.value?.role === "admin");
const isUser = computed(() => isLoggedIn.value);
const canManageSlots = computed(() => Boolean(permissionFlags.value.manage_slots));
const canManageBookings = computed(() => Boolean(permissionFlags.value.manage_bookings));
const canManageFloorPlan = computed(() => Boolean(permissionFlags.value.manage_floor_plan));
const canViewStats = computed(() => Boolean(permissionFlags.value.view_admin_stats));

const headers = computed(() =>
  token.value
    ? {
        Authorization: `Bearer ${token.value}`,
        "Content-Type": "application/json"
      }
    : { "Content-Type": "application/json" }
);

const isPastSlot = (slot) => false;

const formatStatus = (value, slot = null) => {
  if (value === "confirmed") return "ยืนยัน";
  if (value === "cancelled") return "ยกเลิก";
  if (value === "closed") return "ปิดรอบ";
  if (value === "open") return "เปิดจอง";
  return value;
};

const machineVisual = (machine) => {
  const profile = MACHINE_VISUALS[machine.name] || null;
  return {
    image_url:
      profile?.image_url ||
      "https://images.unsplash.com/photo-1517960413843-0aee8e2b3285?auto=format&fit=crop&w=900&q=80",
    zone: profile?.zone || machine.category || "General",
    layout_order: profile?.layout_order || machine.id || 999
  };
};

const normalizeText = (value) => String(value || "").trim().toLowerCase();

const defaultMachinePosition = (index) => {
  const presets = [
    { x: 12, y: 20 },
    { x: 32, y: 20 },
    { x: 52, y: 20 },
    { x: 72, y: 20 },
    { x: 88, y: 20 },
    { x: 12, y: 70 },
    { x: 32, y: 70 },
    { x: 52, y: 70 },
    { x: 72, y: 70 },
    { x: 88, y: 70 }
  ];
  return presets[index] || { x: 50, y: 50 };
};

const ensureFloorPlanPositions = (machines) => {
  const next = { ...floorPlanPositions.value };
  let changed = false;
  machines.forEach((machine, index) => {
    if (!next[machine.id]) {
      next[machine.id] = defaultMachinePosition(index);
      changed = true;
    }
  });
  if (changed) {
    floorPlanPositions.value = next;
  }
};

const fetchApi = async (path, options = {}) => {
  const response = await fetch(`${API_BASE}${path}`, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "เกิดข้อผิดพลาด");
  }
  return data;
};

const loadMyPermissions = async () => {
  if (!isLoggedIn.value) return;
  permissionsLoading.value = true;
  try {
    const data = await fetchApi("/permissions/me", { headers: headers.value });
    const flags = {};
    Object.keys(data.permissions || {}).forEach(key => {
      flags[key] = Boolean(data.permissions[key]);
    });
    permissionFlags.value = {
      manage_slots: false,
      manage_bookings: false,
      manage_floor_plan: false,
      view_admin_stats: false,
      manage_permissions: false,
      manage_users: false,
      view_audit_logs: false,
      ...flags
    };
    permissionMatrix.value = data.matrix || {};
  } finally {
    permissionsLoading.value = false;
  }
};

const loadPermissionMatrix = async () => {
  if (!isAdmin.value) return;
  permissionsLoading.value = true;
  try {
    const data = await fetchApi("/admin/permissions", { headers: headers.value });
    permissionMatrix.value = data.matrix || {};
  } finally {
    permissionsLoading.value = false;
  }
};

const savePermissionMatrix = async () => {
  if (!isAdmin.value) return;
  permissionsSaving.value = true;
  try {
    await fetchApi("/admin/permissions", {
      method: "PUT",
      headers: headers.value,
      body: JSON.stringify({
        matrix: permissionMatrix.value,
        note: permissionNote.value || "Manual update"
      })
    });
    message.value = "บันทึกสิทธิ์ระบบแล้ว";
    permissionNote.value = "";
    await loadMyPermissions();
    await loadPermissionVersions();
  } catch (error) {
    message.value = error.message;
  } finally {
    permissionsSaving.value = false;
  }
};

const loadPermissionVersions = async () => {
  if (!isAdmin.value) return;
  try {
    permissionVersions.value = await fetchApi("/admin/permissions/versions", { headers: headers.value });
  } catch (error) {
    console.error(error);
  }
};

const rollbackPermission = async (versionId) => {
  if (!isAdmin.value) return;
  if (!confirm(`คุณต้องการย้อนกลับไปยังเวอร์ชัน ${versionId} ใช่หรือไม่?`)) return;
  try {
    await fetchApi(`/admin/permissions/rollback/${versionId}`, {
      method: "POST",
      headers: headers.value
    });
    message.value = "ย้อนกลับเวอร์ชันสำเร็จ";
    await loadPermissionMatrix();
    await loadPermissionVersions();
    await loadMyPermissions();
  } catch (error) {
    message.value = error.message;
  }
};

const loadUsersForAdmin = async () => {
  if (!isAdmin.value) return;
  usersLoading.value = true;
  try {
    usersAdmin.value = await fetchApi(`/admin/users?include_deleted=${includeDeletedUsers.value}`, {
      headers: headers.value
    });
  } finally {
    usersLoading.value = false;
  }
};

const softDeleteUser = async (userId) => {
  if (!isAdmin.value) return;
  if (!confirm("คุณต้องการปิดการใช้งานผู้ใช้นี้ใช่หรือไม่?")) return;
  try {
    await fetchApi(`/admin/users/${userId}`, {
      method: "DELETE",
      headers: headers.value
    });
    message.value = "ปิดการใช้งานผู้ใช้สำเร็จ";
    await loadUsersForAdmin();
  } catch (error) {
    message.value = error.message;
  }
};

const restoreUser = async (userId) => {
  if (!isAdmin.value) return;
  try {
    await fetchApi(`/admin/users/${userId}/restore`, {
      method: "POST",
      headers: headers.value
    });
    message.value = "คืนค่าผู้ใช้สำเร็จ";
    await loadUsersForAdmin();
  } catch (error) {
    message.value = error.message;
  }
};

const loadAuditLogs = async () => {
  if (!isAdmin.value) return;
  auditLogsLoading.value = true;
  try {
    auditLogs.value = await fetchApi("/admin/audit-logs", { headers: headers.value });
  } finally {
    auditLogsLoading.value = false;
  }
};

const loadUserStats = async () => {
  if (!isLoggedIn.value) return;
  try {
    userStats.value = await fetchApi("/user/stats", { headers: headers.value });
  } catch (error) { console.error(error); }
};

const loadNotifications = async () => {
  if (!isLoggedIn.value) return;
  try {
    notifications.value = await fetchApi("/notifications", { headers: headers.value });
  } catch (error) { console.error(error); }
};

const markAsRead = async (id) => {
  try {
    await fetchApi(`/notifications/${id}/read`, { method: "PATCH", headers: headers.value });
    await loadNotifications();
  } catch (error) { console.error(error); }
};

const loadAdminOverview = async () => {
  if (!canViewStats.value) return;
  try {
    adminOverview.value = await fetchApi("/admin/stats/overview", { headers: headers.value });
  } catch (error) { console.error(error); }
};

const loadAdminMachines = async () => {
  if (!isAdmin.value) return;
  try {
    adminMachines.value = await fetchApi("/admin/machines", { headers: headers.value });
  } catch (error) { console.error(error); }
};

const updateMachineStatus = async () => {
  if (!isAdmin.value) return;
  try {
    await fetchApi(`/admin/machines/${machineStatusForm.id}/status`, {
      method: "PATCH",
      headers: headers.value,
      body: JSON.stringify({ status: machineStatusForm.status, maintenance_note: machineStatusForm.maintenance_note })
    });
    message.value = "อัปเดตสถานะเครื่องแล้ว";
    await loadAdminMachines();
    machineStatusForm.id = null;
  } catch (error) { message.value = error.message; }
};

const checkIn = async (id) => {
  try {
    await fetchApi(`/bookings/${id}/check-in`, { method: "POST", headers: headers.value });
    message.value = "เช็คอินสำเร็จ! ยินดีต้อนรับครับ";
    showCheckInModal.value = false;
    await loadMyBookings();
    await loadAdminBookings();
  } catch (error) { message.value = error.message; }
};

const checkOut = async (id) => {
  try {
    await fetchApi(`/bookings/${id}/check-out`, { method: "POST", headers: headers.value });
    message.value = "เช็คเอาท์สำเร็จ! เดินทางปลอดภัยครับ";
    await loadMyBookings();
    await loadAdminBookings();
  } catch (error) { message.value = error.message; }
};

const updateProfile = async () => {
  profileLoading.value = true;
  try {
    const body = {};
    if (profileForm.name) body.name = profileForm.name;
    if (profileForm.password) body.password = profileForm.password;
    
    if (Object.keys(body).length === 0) return;
    
    const updated = await fetchApi("/me", {
      method: "PATCH",
      headers: headers.value,
      body: JSON.stringify(body)
    });
    user.value = updated;
    localStorage.setItem("gymslot_user", JSON.stringify(updated));
    message.value = "อัปเดตข้อมูลส่วนตัวเรียบร้อยแล้ว";
    profileForm.password = "";
  } catch (error) {
    message.value = "อัปเดตไม่สำเร็จ: " + error.message;
  } finally {
    profileLoading.value = false;
  }
};

const startPolling = () => {
  if (pollingInterval.value) clearInterval(pollingInterval.value);
  pollingInterval.value = setInterval(() => {
    if (isLoggedIn.value) {
      loadNotifications();
      if (activeTab.value === 'slots') loadSlots();
      if (activeTab.value === 'admin-bookings') loadAdminBookings();
    }
  }, 30000); // Poll every 30 seconds
};

const stopPolling = () => {
  if (pollingInterval.value) {
    clearInterval(pollingInterval.value);
    pollingInterval.value = null;
  }
};

const updateUserPlan = async (userId, plan) => {
  if (!isAdmin.value) return;
  try {
    await fetchApi(`/admin/users/${userId}/plan`, {
      method: "PATCH",
      headers: headers.value,
      body: JSON.stringify({ plan })
    });
    message.value = "อัปเดตแพ็กเกจสมาชิกแล้ว";
    await loadUsersForAdmin();
  } catch (error) {
    message.value = error.message;
  }
};

const loadFloorPlanFromServer = async () => {
  if (!isLoggedIn.value) return;
  const payload = await fetchApi("/floor-plan", { headers: headers.value });
  floorPlanLocked.value = Boolean(payload.is_locked);
  snapSize.value = Number(payload.snap_size || 4);
  const mapped = {};
  (payload.positions || []).forEach((row) => {
    mapped[row.machine_id] = { x: Number(row.pos_x), y: Number(row.pos_y) };
  });
  floorPlanPositions.value = mapped;
  ensureFloorPlanPositions(machineCatalog.value.length ? machineCatalog.value : layoutMachines.value);
  floorPlanDirty.value = false;
};

const saveFloorPlanToServer = async () => {
  if (!canManageFloorPlan.value) return;
  floorPlanSaving.value = true;
  try {
    const source =
      (layoutMachines.value.length ? layoutMachines.value : machineCatalog.value).map((machine) => machine.id) || [];
    const positions = source.map((machineId) => ({
      machine_id: machineId,
      pos_x: floorPlanPositions.value[machineId]?.x ?? 50,
      pos_y: floorPlanPositions.value[machineId]?.y ?? 50
    }));
    await fetchApi("/admin/floor-plan", {
      method: "PUT",
      headers: headers.value,
      body: JSON.stringify({
        positions,
        snap_size: Number(snapSize.value || 4)
      })
    });
    floorPlanDirty.value = false;
    message.value = "บันทึกแปลนกลางสำเร็จ";
  } catch (error) {
    message.value = error.message;
  } finally {
    floorPlanSaving.value = false;
  }
};

const setFloorPlanLock = async (nextLocked) => {
  if (!canManageFloorPlan.value) return;
  try {
    await fetchApi("/admin/floor-plan/lock", {
      method: "PATCH",
      headers: headers.value,
      body: JSON.stringify({ is_locked: nextLocked })
    });
    floorPlanLocked.value = nextLocked;
    message.value = nextLocked ? "ล็อกแปลนแล้ว" : "ปลดล็อกแปลนแล้ว";
  } catch (error) {
    message.value = error.message;
  }
};

const setSession = (payload) => {
  token.value = payload.token;
  user.value = payload.user;
  localStorage.setItem("gymslot_token", payload.token);
  localStorage.setItem("gymslot_user", JSON.stringify(payload.user));
};

const clearSession = () => {
  token.value = "";
  user.value = null;
  localStorage.removeItem("gymslot_token");
  localStorage.removeItem("gymslot_user");
};

const handleAuth = async () => {
  loading.value = true;
  message.value = "";
  try {
    const path = authMode.value === "login" ? "/auth/login" : "/auth/register";
    const body =
      authMode.value === "login"
        ? { email: authForm.email, password: authForm.password }
        : { name: authForm.name, email: authForm.email, password: authForm.password };
    const payload = await fetchApi(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    setSession(payload);
    authForm.name = "";
    authForm.email = "";
    authForm.password = "";
    await bootstrapAfterLogin();
    message.value = "เข้าสู่ระบบสำเร็จ";
  } catch (error) {
    message.value = "Auth failed: " + error.message;
    console.error("Auth error:", error);
  } finally {
    loading.value = false;
  }
};

const logout = () => {
  stopPolling();
  clearSession();
  slots.value = [];
  myBookings.value = [];
  adminBookings.value = [];
  dailyStats.value = null;
  machineCatalog.value = [];
  machineOptions.value = [];
  message.value = "ออกจากระบบแล้ว";
};

const loadSlots = async () => {
  if (!isLoggedIn.value) return;
  slots.value = await fetchApi(`/time-slots?date=${selectedDate.value}`, {
    headers: headers.value
  });
  await syncLayoutSlot();
};

const loadMyBookings = async () => {
  if (!isUser.value) return;
  myBookings.value = await fetchApi("/bookings/my", { headers: headers.value });
};

const loadAdminBookings = async () => {
  if (!canManageBookings.value) return;
  adminBookings.value = await fetchApi(`/admin/bookings?date=${selectedDate.value}`, {
    headers: headers.value
  });
};

const loadStats = async () => {
  if (!canViewStats.value) return;
  dailyStats.value = await fetchApi(`/admin/stats/daily?date=${selectedDate.value}`, {
    headers: headers.value
  });
};

const loadMachineCatalog = async () => {
  if (!isLoggedIn.value) return;
  machineCatalog.value = await fetchApi("/machines", {
    headers: headers.value
  });
};

const loadMachineAvailability = async (timeSlotId, bookingId = null) => {
  const query = bookingId
    ? `/machines/availability?time_slot_id=${timeSlotId}&booking_id=${bookingId}`
    : `/machines/availability?time_slot_id=${timeSlotId}`;
  machineOptions.value = await fetchApi(query, { headers: headers.value });
};

const bootstrapAfterLogin = async () => {
  try {
    // 1. Load basic user info and slots
    await Promise.all([loadSlots(), loadMachineCatalog()]);
    
    // 2. Load permissions (this tells us what we can call next)
    await loadMyPermissions();
    
    // 3. Load other user data
    await Promise.all([
      loadFloorPlanFromServer(),
      loadMyBookings(),
      loadUserStats(),
      loadNotifications()
    ]);
    
    // 4. Load admin data ONLY if user has permissions
    const adminTasks = [];
    if (canManageBookings.value) adminTasks.push(loadAdminBookings());
    if (canViewStats.value) {
      adminTasks.push(loadStats());
      adminTasks.push(loadAdminOverview());
    }
    
    if (isAdmin.value) {
      adminTasks.push(loadPermissionMatrix());
      adminTasks.push(loadPermissionVersions());
      adminTasks.push(loadUsersForAdmin());
      adminTasks.push(loadAuditLogs());
      adminTasks.push(loadAdminMachines());
    }
    
    if (adminTasks.length > 0) {
      await Promise.allSettled(adminTasks);
    }
    
    startPolling();
    activeTab.value = "slots";
  } catch (error) {
    console.error("Bootstrapping error:", error);
    // Don't throw if it's not a critical error, just show the message
    if (!user.value) throw error; 
    message.value = "โหลดข้อมูลบางส่วนไม่สำเร็จ: " + error.message;
  }
};

const selectMachineInPicker = (machine) => {
  if (machine.is_booked && !machine.is_selected) {
    message.value = "⚠️ เครื่องนี้ถูกจองไปแล้ว กรุณาเลือกเครื่องอื่น";
    return;
  }
  selectedMachineId.value = machine.id;
  message.value = `📍 เลือกเครื่อง: ${machine.name}`;
};

const openMachinePickerForNewBooking = async (slot) => {
  machinePickerMode.value = "create";
  machineTargetSlot.value = slot;
  machineTargetBooking.value = null;
  selectedMachineId.value = null;
  pickerZoneFilter.value = "all";
  pickerMuscleFilter.value = "all";
  pickerStatusFilter.value = "all";
  pickerSearch.value = "";
  await loadMachineAvailability(slot.id);
  machinePickerOpen.value = true;
};

const openMachinePickerForExistingBooking = async (booking) => {
  machinePickerMode.value = "update";
  machineTargetSlot.value = {
    id: booking.time_slot_id,
    slot_date: booking.slot_date,
    start_time: booking.start_time,
    end_time: booking.end_time
  };
  machineTargetBooking.value = booking;
  selectedMachineId.value = booking.machine_id || null;
  pickerZoneFilter.value = "all";
  pickerMuscleFilter.value = "all";
  pickerStatusFilter.value = "all";
  pickerSearch.value = "";
  await loadMachineAvailability(booking.time_slot_id, booking.id);
  machinePickerOpen.value = true;
};

const closeMachinePicker = () => {
  machinePickerOpen.value = false;
  machineTargetSlot.value = null;
  machineTargetBooking.value = null;
  machineOptions.value = [];
  selectedMachineId.value = null;
  pickerSearch.value = "";
};

const bookSlotWithMachine = async () => {
  console.log("bookSlotWithMachine called", {
    slot: machineTargetSlot.value?.id,
    machine: selectedMachineId.value
  });
  
  if (!machineTargetSlot.value) {
    message.value = "❌ ข้อมูลรอบเวลาไม่ถูกต้อง กรุณาลองใหม่";
    return;
  }
  
  if (selectedMachineId.value === null) {
    message.value = "⚠️ กรุณาเลือกเครื่องออกกำลังกายก่อนกดยืนยัน";
    return;
  }
  
  bookingProcessing.value = true;
  message.value = "⏳ กำลังประมวลผลการจอง...";
  
  try {
    const payload = {
      time_slot_id: Number(machineTargetSlot.value.id),
      machine_id: Number(selectedMachineId.value)
    };
    
    console.log("Sending booking payload:", payload);
    
    await fetchApi("/bookings", {
      method: "POST",
      headers: headers.value,
      body: JSON.stringify(payload)
    });
    
    message.value = "✅ จองรอบและเครื่องสำเร็จ!";
    // Add alert fallback to be 100% sure the user sees it
    alert("จองสำเร็จ!");
    closeMachinePicker();
    await Promise.all([loadSlots(), loadMyBookings(), loadUserStats()]);
  } catch (error) {
    console.error("Booking submission failed:", error);
    message.value = "❌ จองไม่สำเร็จ: " + error.message;
    alert("จองไม่สำเร็จ: " + error.message);
  } finally {
    bookingProcessing.value = false;
  }
};

const updateMachineForBooking = async () => {
  if (!machineTargetBooking.value || !selectedMachineId.value) {
    message.value = "⚠️ กรุณาเลือกเครื่องก่อนบันทึก";
    return;
  }
  bookingProcessing.value = true;
  try {
    await fetchApi(`/bookings/${machineTargetBooking.value.id}/machine`, {
      method: "POST",
      headers: headers.value,
      body: JSON.stringify({ machine_id: Number(selectedMachineId.value) })
    });
    message.value = "✅ เปลี่ยนเครื่องสำหรับการจองนี้แล้ว";
    closeMachinePicker();
    await Promise.all([loadSlots(), loadMyBookings()]);
  } catch (error) {
    message.value = "❌ เปลี่ยนเครื่องไม่สำเร็จ: " + error.message;
  } finally {
    bookingProcessing.value = false;
  }
};

const removeMachineFromBooking = async (bookingId) => {
  try {
    await fetchApi(`/bookings/${bookingId}/machine`, {
      method: "DELETE",
      headers: headers.value
    });
    message.value = "ยกเลิกการผูกเครื่องแล้ว";
    await loadMyBookings();
  } catch (error) {
    message.value = error.message;
  }
};

const cancelBooking = async (bookingId) => {
  try {
    await fetchApi(`/bookings/${bookingId}`, {
      method: "DELETE",
      headers: headers.value
    });
    message.value = "ยกเลิกการจองแล้ว";
    await loadSlots();
    await loadMyBookings();
  } catch (error) {
    message.value = error.message;
  }
};

const editSlot = (slot) => {
  slotForm.id = slot.id;
  slotForm.slot_date = slot.slot_date;
  slotForm.start_time = slot.start_time;
  slotForm.end_time = slot.end_time;
  slotForm.max_capacity = slot.max_capacity;
  slotForm.status = slot.status;
};

const resetSlotForm = () => {
  slotForm.id = null;
  slotForm.slot_date = selectedDate.value;
  slotForm.start_time = "08:00";
  slotForm.end_time = "09:00";
  slotForm.max_capacity = 20;
  slotForm.status = "open";
};

const saveSlot = async () => {
  try {
    const body = {
      slot_date: slotForm.slot_date,
      start_time: slotForm.start_time,
      end_time: slotForm.end_time,
      max_capacity: Number(slotForm.max_capacity),
      status: slotForm.status
    };
    if (slotForm.id) {
      await fetchApi(`/admin/time-slots/${slotForm.id}`, {
        method: "PUT",
        headers: headers.value,
        body: JSON.stringify(body)
      });
      message.value = "แก้ไขช่วงเวลาสำเร็จ";
    } else {
      await fetchApi("/admin/time-slots", {
        method: "POST",
        headers: headers.value,
        body: JSON.stringify(body)
      });
      message.value = "เพิ่มช่วงเวลาสำเร็จ";
    }
    resetSlotForm();
    await loadSlots();
    await loadAdminBookings();
    await loadStats();
  } catch (error) {
    message.value = error.message;
  }
};

const removeSlot = async (id) => {
  try {
    await fetchApi(`/admin/time-slots/${id}`, {
      method: "DELETE",
      headers: headers.value
    });
    message.value = "ลบช่วงเวลาแล้ว";
    await loadSlots();
    await loadAdminBookings();
    await loadStats();
  } catch (error) {
    message.value = error.message;
  }
};

const updateBookingStatus = async (bookingId, status) => {
  try {
    await fetchApi(`/admin/bookings/${bookingId}/status`, {
      method: "PATCH",
      headers: headers.value,
      body: JSON.stringify({ status })
    });
    message.value = "อัปเดตสถานะการจองแล้ว";
    await loadSlots();
    await loadAdminBookings();
    await loadStats();
  } catch (error) {
    message.value = error.message;
  }
};

const canUserBook = (slot) => true;

const canCancel = (booking) =>
  booking.status === "confirmed" &&
  new Date(`${booking.slot_date}T${booking.start_time}:00`) > new Date();

const mergedMachineCatalog = computed(() =>
  machineCatalog.value
    .map((machine) => ({
      ...machine,
      ...machineVisual(machine)
    }))
    .sort((a, b) => a.layout_order - b.layout_order)
);

const catalogZoneOptions = computed(() => [
  "all",
  ...new Set(mergedMachineCatalog.value.map((machine) => machine.zone))
]);

const catalogMuscleOptions = computed(() => [
  "all",
  ...new Set(mergedMachineCatalog.value.map((machine) => machine.muscle_group))
]);

const filteredMachineCatalog = computed(() => {
  return mergedMachineCatalog.value.filter((machine) => {
    const query = normalizeText(catalogSearch.value);
    if (query) {
      const target = `${machine.name} ${machine.muscle_group} ${machine.category} ${machine.zone}`;
      if (!normalizeText(target).includes(query)) {
        return false;
      }
    }
    if (catalogZoneFilter.value !== "all" && machine.zone !== catalogZoneFilter.value) {
      return false;
    }
    if (catalogMuscleFilter.value !== "all" && machine.muscle_group !== catalogMuscleFilter.value) {
      return false;
    }
    return true;
  });
});

const mergedPickerMachines = computed(() =>
  machineOptions.value
    .map((machine) => ({
      ...machine,
      ...machineVisual(machine)
    }))
    .sort((a, b) => a.layout_order - b.layout_order)
);

const pickerZoneOptions = computed(() => [
  "all",
  ...new Set(mergedPickerMachines.value.map((machine) => machine.zone))
]);

const pickerMuscleOptions = computed(() => [
  "all",
  ...new Set(mergedPickerMachines.value.map((machine) => machine.muscle_group))
]);

const filteredPickerMachines = computed(() =>
  mergedPickerMachines.value.filter((machine) => {
    const query = normalizeText(pickerSearch.value);
    if (query) {
      const target = `${machine.name} ${machine.muscle_group} ${machine.category} ${machine.zone}`;
      if (!normalizeText(target).includes(query)) {
        return false;
      }
    }
    if (pickerZoneFilter.value !== "all" && machine.zone !== pickerZoneFilter.value) {
      return false;
    }
    if (pickerMuscleFilter.value !== "all" && machine.muscle_group !== pickerMuscleFilter.value) {
      return false;
    }
    if (pickerStatusFilter.value === "available") {
      return !machine.is_booked || machine.is_selected;
    }
    if (pickerStatusFilter.value === "booked") {
      return machine.is_booked && !machine.is_selected;
    }
    return true;
  })
);

const mergedLayoutMachines = computed(() =>
  layoutMachines.value
    .map((machine) => ({
      ...machine,
      ...machineVisual(machine)
    }))
    .sort((a, b) => a.layout_order - b.layout_order)
);

const layoutMuscleOptions = computed(() => [
  "all",
  ...new Set(mergedLayoutMachines.value.map((machine) => machine.muscle_group))
]);

const filteredLayoutMachines = computed(() =>
  mergedLayoutMachines.value.filter((machine) => {
    const query = normalizeText(layoutSearch.value);
    if (query) {
      const target = `${machine.name} ${machine.muscle_group} ${machine.category} ${machine.zone}`;
      if (!normalizeText(target).includes(query)) {
        return false;
      }
    }
    if (layoutZoneFilter.value !== "all" && machine.zone !== layoutZoneFilter.value) {
      return false;
    }
    if (layoutMuscleFilter.value !== "all" && machine.muscle_group !== layoutMuscleFilter.value) {
      return false;
    }
    if (layoutStatusFilter.value === "available") {
      return !machine.is_booked;
    }
    if (layoutStatusFilter.value === "booked") {
      return machine.is_booked;
    }
    return true;
  })
);

const selectedLayoutSlot = computed(() => slots.value.find((slot) => slot.id === Number(layoutSlotId.value)) || null);

const availableMachineCount = computed(
  () => machineOptions.value.filter((machine) => !machine.is_booked || machine.is_selected).length
);

const floorPlanMachineNodes = computed(() =>
  filteredLayoutMachines.value.map((machine) => ({
    ...machine,
    position: floorPlanPositions.value[machine.id] || { x: 50, y: 50 }
  }))
);

const canEditFloorPlan = computed(() => canManageFloorPlan.value && !floorPlanLocked.value);
const snappedValue = (value) => {
  const step = Number(snapSize.value || 4);
  if (!step || step <= 0) return value;
  return Math.round(value / step) * step;
};

const handleMachineClick = (machine) => {
  if (machine.is_booked) return;
  if (!selectedLayoutSlot.value) return;
  
  // Open picker with this machine selected
  machinePickerMode.value = "create";
  machineTargetSlot.value = selectedLayoutSlot.value;
  machineTargetBooking.value = null;
  selectedMachineId.value = machine.id;
  pickerZoneFilter.value = "all";
  pickerMuscleFilter.value = "all";
  pickerStatusFilter.value = "all";
  pickerSearch.value = "";
  loadMachineAvailability(selectedLayoutSlot.value.id);
  machinePickerOpen.value = true;
};

const startMachineDrag = (machineId, event) => {
  // If not admin or layout is locked, check if user wants to book this machine
  if (!canEditFloorPlan.value) {
    const machine = layoutMachines.value.find(m => m.id === machineId);
    if (machine && !machine.is_booked) {
      handleMachineClick(machine);
    }
    return;
  }
  if (!floorPlanRef.value) return;
  const board = floorPlanRef.value.getBoundingClientRect();
  const current = floorPlanPositions.value[machineId] || { x: 50, y: 50 };
  const currentX = (current.x / 100) * board.width;
  const currentY = (current.y / 100) * board.height;
  dragMachineId.value = machineId;
  dragOffset.value = {
    x: event.clientX - board.left - currentX,
    y: event.clientY - board.top - currentY
  };
  window.addEventListener("pointermove", onMachineDrag);
  window.addEventListener("pointerup", stopMachineDrag);
};

const onMachineDrag = (event) => {
  if (!dragMachineId.value || !floorPlanRef.value) return;
  const board = floorPlanRef.value.getBoundingClientRect();
  const x = ((event.clientX - board.left - dragOffset.value.x) / board.width) * 100;
  const y = ((event.clientY - board.top - dragOffset.value.y) / board.height) * 100;
  const snapX = snappedValue(x);
  const snapY = snappedValue(y);
  floorPlanPositions.value = {
    ...floorPlanPositions.value,
    [dragMachineId.value]: {
      x: Math.min(92, Math.max(8, Number(snapX.toFixed(2)))),
      y: Math.min(92, Math.max(8, Number(snapY.toFixed(2))))
    }
  };
  floorPlanDirty.value = true;
};

const stopMachineDrag = () => {
  if (!dragMachineId.value) return;
  dragMachineId.value = null;
  window.removeEventListener("pointermove", onMachineDrag);
  window.removeEventListener("pointerup", stopMachineDrag);
};

const syncLayoutSlot = async () => {
  if (!slots.value.length) {
    layoutSlotId.value = null;
    layoutMachines.value = [];
    return;
  }
  const existing = slots.value.find((slot) => slot.id === Number(layoutSlotId.value));
  if (!existing) {
    const now = new Date();
    const preferredOpen = slots.value.find((slot) => {
        const slotTime = new Date(`${slot.slot_date}T${slot.start_time}:00`);
        return slot.status === "open" && slotTime > now;
    }) || slots.value.find(s => s.status === "open") || slots.value[0];
    layoutSlotId.value = preferredOpen.id;
  }
  if (layoutSlotId.value) {
    await loadLayoutMachines();
  }
};

const loadLayoutMachines = async () => {
  if (!layoutSlotId.value || !isLoggedIn.value) return;
  layoutMachines.value = await fetchApi(`/machines/availability?time_slot_id=${layoutSlotId.value}`, {
    headers: headers.value
  });
  ensureFloorPlanPositions(layoutMachines.value);
};

onMounted(async () => {
  if (!isLoggedIn.value) return;
  try {
    const me = await fetchApi("/me", { headers: headers.value });
    user.value = me;
    localStorage.setItem("gymslot_user", JSON.stringify(me));
    await bootstrapAfterLogin();
  } catch {
    clearSession();
  }
});

onBeforeUnmount(() => {
  stopMachineDrag();
});
</script>

<template>
  <div class="container">
    <header class="header glass">
      <div>
        <h1><span class="brand-glow">Gym</span><span class="brand-accent">Slot</span></h1>
        <p>Smart Booking Platform for Elite Fitness Experience</p>
      </div>
        <div v-if="isLoggedIn" class="header-actions">
          <div class="notification-wrapper">
            <button class="btn icon" @click="activeTab = 'notifications'">
              🔔 <span v-if="unreadNotificationCount > 0" class="badge">{{ unreadNotificationCount }}</span>
            </button>
          </div>
          <button class="btn" @click="activeTab = 'profile'; profileForm.name = user.name">👤 โปรไฟล์</button>
          <span class="pill">{{ user.name }} · {{ user.role }}</span>
          <button class="btn danger" @click="logout">ออกจากระบบ</button>
        </div>
    </header>

    <p v-if="message" class="message">{{ message }}</p>

    <section v-if="!isLoggedIn" class="card auth">
      <h2>{{ authMode === "login" ? "เข้าสู่ระบบ" : "สมัครสมาชิก" }} GymSlot</h2>
      <form @submit.prevent="handleAuth">
        <label v-if="authMode === 'register'">
          ชื่อ
          <input v-model="authForm.name" required type="text" />
        </label>
        <label>
          อีเมล
          <input v-model="authForm.email" required type="email" />
        </label>
        <label>
          รหัสผ่าน
          <input v-model="authForm.password" required type="password" minlength="6" />
        </label>
        <button class="btn primary" type="submit" :disabled="loading">
          {{ loading ? "กำลังดำเนินการ..." : authMode === "login" ? "เข้าสู่ระบบ" : "สมัครสมาชิก" }}
        </button>
      </form>
      <button class="btn link" @click="authMode = authMode === 'login' ? 'register' : 'login'">
        {{ authMode === "login" ? "ยังไม่มีบัญชี? สมัครสมาชิก" : "มีบัญชีแล้ว? เข้าสู่ระบบ" }}
      </button>
      <p class="hint">บัญชีผู้ดูแลเริ่มต้น: admin@gymslot.local / Admin1234</p>
    </section>

    <section v-else>
      <section class="hero-strip glass">
        <div class="hero-item">
          <span class="label">การจองทั้งหมด</span>
          <strong class="value">{{ userStats.totalBookings }} ครั้ง</strong>
        </div>
        <div class="hero-item">
          <span class="label">เครื่องโปรดของคุณ</span>
          <strong class="value">{{ userStats.favoriteMachine }}</strong>
        </div>
        <div class="hero-item">
          <span class="label">สถานะสมาชิก</span>
          <strong class="value">{{ user.plan || "Premium" }}</strong>
        </div>
        <div v-if="canViewStats" class="hero-item admin">
          <span class="label">เช็คอินวันนี้</span>
          <strong class="value">{{ adminOverview.checkInToday }} คน</strong>
        </div>
      </section>

      <div class="toolbar">
        <label>
          วันที่
          <input v-model="selectedDate" type="date" @change="loadSlots(); loadAdminBookings(); loadStats()" />
        </label>
        <div class="tabs">
          <button
            v-if="isUser"
            class="btn"
            :class="{ primary: activeTab === 'slots' }"
            @click="activeTab = 'slots'"
          >
            จองรอบ
          </button>
          <button
            v-if="isUser"
            class="btn"
            :class="{ primary: activeTab === 'history' }"
            @click="activeTab = 'history'"
          >
            ประวัติการจอง
          </button>
          <button
            v-if="canManageSlots"
            class="btn"
            :class="{ primary: activeTab === 'admin-slots' }"
            @click="activeTab = 'admin-slots'"
          >
            จัดการช่วงเวลา
          </button>
          <button
            v-if="canManageBookings"
            class="btn"
            :class="{ primary: activeTab === 'admin-bookings' }"
            @click="activeTab = 'admin-bookings'"
          >
            รายการจอง
          </button>
          <button
            v-if="canViewStats"
            class="btn"
            :class="{ primary: activeTab === 'stats' }"
            @click="activeTab = 'stats'"
          >
            สถิติรายวัน
          </button>
          <button
            v-if="isAdmin"
            class="btn"
            :class="{ primary: activeTab === 'admin-permissions' }"
            @click="activeTab = 'admin-permissions'"
          >
            สิทธิ์ระบบ
          </button>
          <button
            v-if="isAdmin"
            class="btn"
            :class="{ primary: activeTab === 'audit-logs' }"
            @click="activeTab = 'audit-logs'"
          >
            Audit Log
          </button>
          <button
            v-if="isAdmin"
            class="btn"
            :class="{ primary: activeTab === 'admin-machines' }"
            @click="activeTab = 'admin-machines'"
          >
            เครื่อง/ซ่อมบำรุง
          </button>
        </div>
      </div>

      <section v-if="activeTab === 'slots'" class="card">
        <h2>ตารางเวลาให้บริการ + จองเครื่องฟิตเนส</h2>
        <table>
          <thead>
            <tr>
              <th>ช่วงเวลา</th>
              <th>สถานะรอบ</th>
              <th>จองแล้ว</th>
              <th>ว่าง</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="slot in slots" :key="slot.id">
              <td>{{ slot.start_time }} - {{ slot.end_time }}</td>
              <td>{{ formatStatus(slot.status, slot) }}</td>
              <td>{{ slot.booked_count }}/{{ slot.max_capacity }}</td>
              <td>{{ slot.available_count }}</td>
              <td>
                <button class="btn primary" :disabled="!canUserBook(slot)" @click="openMachinePickerForNewBooking(slot)">
                  จองพร้อมเลือกเครื่อง
                </button>
              </td>
            </tr>
            <tr v-if="slots.length === 0">
              <td colspan="5">ไม่มีช่วงเวลาในวันที่เลือก</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="activeTab === 'slots'" class="card">
        <h2>แผนผังฟิตเนส (Machine Layout)</h2>
        <div v-if="canManageFloorPlan" class="floor-admin-bar">
          <span class="hint">โหมดผู้ดูแล: {{ floorPlanLocked ? "ล็อกการแก้ไข" : "แก้ไขได้" }}</span>
          <label>
            Snap (%)
            <input v-model.number="snapSize" type="number" min="1" max="20" step="1" />
          </label>
          <button class="btn" @click="setFloorPlanLock(!floorPlanLocked)">
            {{ floorPlanLocked ? "ปลดล็อกแปลน" : "ล็อกแปลน" }}
          </button>
          <button class="btn primary" :disabled="!floorPlanDirty || floorPlanSaving" @click="saveFloorPlanToServer">
            {{ floorPlanSaving ? "กำลังบันทึก..." : "บันทึกแปลนกลาง" }}
          </button>
        </div>
        <div class="filter-bar">
          <label>
            รอบเวลา
            <select v-model.number="layoutSlotId" @change="loadLayoutMachines">
              <option v-for="slot in slots" :key="slot.id" :value="slot.id">
                {{ slot.start_time }} - {{ slot.end_time }} ({{ formatStatus(slot.status, slot) }})
              </option>
            </select>
          </label>
          <label>
            โซน
            <select v-model="layoutZoneFilter">
              <option v-for="zone in catalogZoneOptions" :key="`layout-${zone}`" :value="zone">
                {{ zone === "all" ? "ทั้งหมด" : zone }}
              </option>
            </select>
          </label>
          <label>
            กล้ามเนื้อ
            <select v-model="layoutMuscleFilter">
              <option v-for="muscle in layoutMuscleOptions" :key="`layout-muscle-${muscle}`" :value="muscle">
                {{ muscle === "all" ? "ทั้งหมด" : muscle }}
              </option>
            </select>
          </label>
          <label class="search">
            ค้นหาเครื่อง
            <input v-model="layoutSearch" type="text" placeholder="พิมพ์ชื่อเครื่องหรือกล้ามเนื้อ" />
          </label>
          <label>
            สถานะ
            <select v-model="layoutStatusFilter">
              <option value="all">ทั้งหมด</option>
              <option value="available">ว่าง</option>
              <option value="booked">ถูกจองแล้ว</option>
            </select>
          </label>
        </div>
        <p class="hint" v-if="selectedLayoutSlot">
          กำลังดูแผนผังรอบเวลา {{ selectedLayoutSlot.start_time }} - {{ selectedLayoutSlot.end_time }}
        </p>
        <p class="hint" v-if="!canManageFloorPlan || floorPlanLocked">แปลนอยู่ในโหมดอ่านอย่างเดียว</p>
        <div ref="floorPlanRef" class="floor-plan-board" :class="{ readonly: !canEditFloorPlan }">
          <article
            v-for="machine in floorPlanMachineNodes"
            :key="`plan-${machine.id}`"
            class="plan-node"
            :class="{ booked: machine.is_booked, readonly: !canEditFloorPlan }"
            :style="{ left: `${machine.position.x}%`, top: `${machine.position.y}%` }"
            @pointerdown.prevent="startMachineDrag(machine.id, $event)"
          >
            <img :src="machine.image_url" :alt="machine.name" class="plan-photo" />
            <strong>{{ machine.name }}</strong>
            <small>{{ machine.zone }}</small>
          </article>
        </div>
        <div class="layout-grid">
          <article
            v-for="machine in filteredLayoutMachines"
            :key="`layout-${machine.id}`"
            class="layout-machine"
            :class="{ booked: machine.is_booked }"
          >
            <img :src="machine.image_url" :alt="machine.name" class="machine-photo" />
            <div class="layout-body">
              <h3>{{ machine.name }}</h3>
              <p>{{ machine.zone }} · {{ machine.category }}</p>
              <span class="tag" :class="{ on: !machine.is_booked }">
                {{ machine.is_booked ? "ถูกจองแล้ว" : "พร้อมใช้งาน" }}
              </span>
            </div>
          </article>
          <p v-if="filteredLayoutMachines.length === 0" class="hint">ไม่พบเครื่องตามเงื่อนไขที่เลือก</p>
        </div>
      </section>

      <section v-if="activeTab === 'history'" class="card">
        <h2>ประวัติการจอง</h2>
        <table>
          <thead>
            <tr>
              <th>วันที่</th>
              <th>เวลา</th>
              <th>สถานะ</th>
              <th>เครื่อง</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="booking in myBookings" :key="booking.id">
              <td>{{ booking.slot_date }}</td>
              <td>{{ booking.start_time }} - {{ booking.end_time }}</td>
              <td>{{ formatStatus(booking.status) }}</td>
              <td>
                <span v-if="booking.machine_name">
                  {{ booking.machine_name }}
                </span>
                <span v-else>ยังไม่เลือกเครื่อง</span>
              </td>
              <td>
                <div class="row">
                  <button v-if="!booking.check_in_at && canCancel(booking)" class="btn primary glow" @click="checkInTarget = booking; showCheckInModal = true">
                    Check-in 📍
                  </button>
                  <button v-if="booking.check_in_at && !booking.check_out_at" class="btn warning" @click="checkOut(booking.id)">
                    Check-out 🏃
                  </button>
                  <span v-if="booking.check_out_at" class="pill success">เสร็จสิ้น</span>
                  
                  <button class="btn" :disabled="!canCancel(booking) || booking.check_in_at" @click="openMachinePickerForExistingBooking(booking)">
                    เปลี่ยนเครื่อง
                  </button>
                  <button class="btn danger" :disabled="!canCancel(booking) || booking.check_in_at" @click="cancelBooking(booking.id)">
                    ยกเลิกรอบ
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="myBookings.length === 0">
              <td colspan="5">ยังไม่มีข้อมูลการจอง</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="activeTab === 'history'" class="card">
        <h2>โซนเครื่องฟิตเนส 10 รายการ</h2>
        <div class="filter-bar">
          <label>
            โซน
            <select v-model="catalogZoneFilter">
              <option v-for="zone in catalogZoneOptions" :key="`catalog-${zone}`" :value="zone">
                {{ zone === "all" ? "ทั้งหมด" : zone }}
              </option>
            </select>
          </label>
          <label>
            กล้ามเนื้อ
            <select v-model="catalogMuscleFilter">
              <option v-for="muscle in catalogMuscleOptions" :key="`catalog-muscle-${muscle}`" :value="muscle">
                {{ muscle === "all" ? "ทั้งหมด" : muscle }}
              </option>
            </select>
          </label>
          <label class="search">
            ค้นหาเครื่อง
            <input v-model="catalogSearch" type="text" placeholder="ค้นหาชื่อเครื่องหรือกล้ามเนื้อ" />
          </label>
        </div>
        <div class="machine-grid">
          <article v-for="machine in filteredMachineCatalog" :key="machine.id" class="machine-card">
            <img :src="machine.image_url" :alt="machine.name" class="machine-photo" />
            <div class="machine-head">
              <h3>{{ machine.name }}</h3>
              <span class="tag on">{{ machine.zone }}</span>
            </div>
            <p>{{ machine.category }} · {{ machine.muscle_group }}</p>
          </article>
          <p v-if="filteredMachineCatalog.length === 0" class="hint">ไม่พบเครื่องในโซนที่เลือก</p>
        </div>
      </section>

      <section v-if="activeTab === 'admin-slots'" class="grid">
        <div class="card">
          <h2>{{ slotForm.id ? "แก้ไขช่วงเวลา" : "เพิ่มช่วงเวลา" }}</h2>
          <form @submit.prevent="saveSlot">
            <label>
              วันที่
              <input v-model="slotForm.slot_date" type="date" required />
            </label>
            <label>
              เวลาเริ่ม
              <input v-model="slotForm.start_time" type="time" required />
            </label>
            <label>
              เวลาสิ้นสุด
              <input v-model="slotForm.end_time" type="time" required />
            </label>
            <label>
              จำนวนสูงสุด
              <input v-model.number="slotForm.max_capacity" type="number" min="1" required />
            </label>
            <label>
              สถานะรอบ
              <select v-model="slotForm.status">
                <option value="open">เปิด</option>
                <option value="closed">ปิดรอบ</option>
              </select>
            </label>
            <div class="row">
              <button class="btn primary" type="submit">{{ slotForm.id ? "บันทึก" : "เพิ่ม" }}</button>
              <button class="btn" type="button" @click="resetSlotForm">ล้างข้อมูล</button>
            </div>
          </form>
        </div>
        <div class="card">
          <h2>ช่วงเวลาในวันที่เลือก</h2>
          <table>
            <thead>
              <tr>
                <th>ช่วงเวลา</th>
                <th>สถานะ</th>
                <th>จำนวนสูงสุด</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="slot in slots" :key="slot.id">
                <td>{{ slot.start_time }} - {{ slot.end_time }}</td>
                <td>{{ formatStatus(slot.status) }}</td>
                <td>{{ slot.max_capacity }}</td>
                <td class="row">
                  <button class="btn" @click="editSlot(slot)">แก้ไข</button>
                  <button class="btn danger" @click="removeSlot(slot.id)">ลบ</button>
                </td>
              </tr>
              <tr v-if="slots.length === 0">
                <td colspan="4">ไม่มีข้อมูลช่วงเวลา</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section v-if="activeTab === 'admin-bookings'" class="card">
        <h2>รายการจองทั้งหมด</h2>
        <table>
          <thead>
            <tr>
              <th>ผู้ใช้</th>
              <th>วันที่</th>
              <th>เวลา</th>
              <th>เครื่อง</th>
              <th>สถานะ</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="booking in adminBookings" :key="booking.id">
              <td>{{ booking.user_name }} ({{ booking.user_email }})</td>
              <td>{{ booking.slot_date }}</td>
              <td>{{ booking.start_time }} - {{ booking.end_time }}</td>
              <td>{{ booking.machine_name || "-" }}</td>
              <td>
                <select
                  :value="booking.status"
                  @change="updateBookingStatus(booking.id, $event.target.value)"
                >
                  <option value="confirmed">ยืนยัน</option>
                  <option value="cancelled">ยกเลิก</option>
                  <option value="closed">ปิดรอบ</option>
                </select>
              </td>
            </tr>
            <tr v-if="adminBookings.length === 0">
              <td colspan="5">ไม่มีข้อมูลการจอง</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="activeTab === 'stats'" class="card stats" v-show="dailyStats">
        <h2>สถิติการเข้าใช้บริการรายวัน</h2>
        <div class="stat-grid" v-if="dailyStats">
          <div class="stat-item">
            <span>จำนวนรอบ</span>
            <strong>{{ dailyStats.total_slots }}</strong>
          </div>
          <div class="stat-item">
            <span>ความจุรวม</span>
            <strong>{{ dailyStats.total_capacity }}</strong>
          </div>
          <div class="stat-item">
            <span>ผู้จองทั้งหมด</span>
            <strong>{{ dailyStats.total_booked }}</strong>
          </div>
          <div class="stat-item">
            <span>ที่ว่างรวม</span>
            <strong>{{ dailyStats.total_available }}</strong>
          </div>
          <div class="stat-item">
            <span>อัตราการใช้งาน</span>
            <strong>{{ dailyStats.utilization_percent }}%</strong>
          </div>
        </div>

        <div class="dashboard-visuals" style="margin-top: 2rem; display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
            <div class="card glass">
                <h3>ภาพรวมระบบ (Overview)</h3>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-top: 1rem;">
                    <div class="stat-item">
                        <span>สมาชิกทั้งหมด</span>
                        <strong>{{ adminOverview.totalUsers }}</strong>
                    </div>
                    <div class="stat-item">
                        <span>เครื่องทั้งหมด</span>
                        <strong>{{ adminOverview.totalMachines }}</strong>
                    </div>
                </div>
            </div>
            <div class="card glass">
                <h3>ความหนาแน่นวันนี้</h3>
                <div class="progress-bar-container" style="margin-top: 1rem;">
                    <p>อัตราการเช็คอิน (เทียบกับการจอง): {{ ((adminOverview.checkInToday / (adminOverview.activeBookings || 1)) * 100).toFixed(0) }}%</p>
                    <div style="height: 10px; background: #334155; border-radius: 5px; overflow: hidden; margin-top: 0.5rem;">
                        <div :style="{ width: (adminOverview.checkInToday / (adminOverview.activeBookings || 1) * 100) + '%', height: '100%', background: '#fb923c' }"></div>
                    </div>
                </div>
            </div>
        </div>
      </section>

      <section v-if="activeTab === 'admin-permissions' && isAdmin" class="card">
        <h2>Permission Matrix และแพ็กเกจสมาชิก</h2>
        <div class="admin-permission-grid">
          <div>
            <h3>สิทธิ์รายฟีเจอร์</h3>
            <table>
              <thead>
                <tr>
                  <th>Feature</th>
                  <th>Basic</th>
                  <th>Premium</th>
                  <th>Admin</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, key) in permissionMatrix" :key="key">
                  <td>{{ key }}</td>
                  <td><input v-model="permissionMatrix[key].basic" type="checkbox" :disabled="key === 'manage_permissions' || key === 'manage_users'" /></td>
                  <td><input v-model="permissionMatrix[key].premium" type="checkbox" :disabled="key === 'manage_permissions' || key === 'manage_users'" /></td>
                  <td><input v-model="permissionMatrix[key].admin" type="checkbox" disabled /></td>
                </tr>
              </tbody>
            </table>
            <div class="row" style="margin-top: 1rem;">
              <input v-model="permissionNote" type="text" placeholder="หมายเหตุการแก้ไข (เช่น เพิ่มสิทธิ์สถิติ)" style="flex: 1;" />
            </div>
            <div class="row" style="margin-top: 0.5rem;">
              <button class="btn" :disabled="permissionsLoading" @click="loadPermissionMatrix">รีโหลดสิทธิ์</button>
              <button class="btn primary" :disabled="permissionsSaving" @click="savePermissionMatrix">
                {{ permissionsSaving ? "กำลังบันทึก..." : "บันทึก Permission Matrix" }}
              </button>
            </div>

            <h3 style="margin-top: 2rem;">ประวัติเวอร์ชัน Permission</h3>
            <div style="max-height: 300px; overflow-y: auto;">
              <table>
                <thead>
                  <tr>
                    <th>วันที่</th>
                    <th>โดย</th>
                    <th>หมายเหตุ</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="v in permissionVersions" :key="v.id">
                    <td>{{ new Date(v.created_at).toLocaleString() }}</td>
                    <td>{{ v.user_name }}</td>
                    <td>{{ v.note }}</td>
                    <td>
                      <button class="btn" @click="rollbackPermission(v.id)">ย้อนกลับ</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h3>สมาชิกและแพ็กเกจ</h3>
            <label style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 1rem;">
              <input type="checkbox" v-model="includeDeletedUsers" @change="loadUsersForAdmin" />
              แสดงผู้ใช้ที่ถูกปิดการใช้งาน
            </label>
            <table>
              <thead>
                <tr>
                  <th>ชื่อ</th>
                  <th>Role</th>
                  <th>Plan</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="member in usersAdmin" :key="member.id" :style="member.is_deleted ? 'opacity: 0.5' : ''">
                  <td>
                    {{ member.name }}
                    <span v-if="member.is_deleted" class="tag">ปิดการใช้งาน</span>
                  </td>
                  <td>{{ member.role }}</td>
                  <td>
                    <select :value="member.plan" :disabled="member.role === 'admin' || member.is_deleted" @change="updateUserPlan(member.id, $event.target.value)">
                      <option value="basic">basic</option>
                      <option value="premium">premium</option>
                    </select>
                  </td>
                  <td>
                    <button v-if="!member.is_deleted && member.role !== 'admin'" class="btn danger" @click="softDeleteUser(member.id)">ปิดใช้งาน</button>
                    <button v-if="member.is_deleted" class="btn" @click="restoreUser(member.id)">เปิดใช้งาน</button>
                  </td>
                </tr>
              </tbody>
            </table>
            <button class="btn" :disabled="usersLoading" @click="loadUsersForAdmin">รีโหลดสมาชิก</button>
          </div>
        </div>
      </section>

      <section v-if="activeTab === 'audit-logs' && isAdmin" class="card">
        <h2>Audit Logs (ประวัติการดำเนินการสำคัญ)</h2>
        <div style="max-height: 600px; overflow-y: auto;">
          <table>
            <thead>
              <tr>
                <th>เวลา</th>
                <th>ผู้ดำเนินการ</th>
                <th>การกระทำ</th>
                <th>เป้าหมาย</th>
                <th>ID</th>
                <th>ข้อมูลก่อน</th>
                <th>ข้อมูลหลัง</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="log in auditLogs" :key="log.id">
                <td>{{ new Date(log.created_at).toLocaleString() }}</td>
                <td>{{ log.user_name || 'System' }}</td>
                <td><span class="pill">{{ log.action }}</span></td>
                <td>{{ log.target_type }}</td>
                <td>{{ log.target_id }}</td>
                <td style="font-size: 0.8rem; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" :title="log.before_data">
                  {{ log.before_data }}
                </td>
                <td style="font-size: 0.8rem; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" :title="log.after_data">
                  {{ log.after_data }}
                </td>
              </tr>
              <tr v-if="auditLogs.length === 0">
                <td colspan="7">ไม่มีข้อมูลประวัติ</td>
              </tr>
            </tbody>
          </table>
        </div>
        <button class="btn" :disabled="auditLogsLoading" @click="loadAuditLogs" style="margin-top: 1rem;">รีโหลดประวัติ</button>
      </section>
      <section v-if="activeTab === 'notifications'" class="card">
        <div class="header-with-action">
          <h2>การแจ้งเตือน</h2>
          <button class="btn" @click="notifications.forEach(n => !n.is_read && markAsRead(n.id))">อ่านทั้งหมด</button>
        </div>
        <div class="notification-list">
          <article v-for="n in notifications" :key="n.id" class="notification-item" :class="{ unread: !n.is_read, [n.type]: true }">
            <div class="n-body">
              <h4>{{ n.title }}</h4>
              <p>{{ n.content }}</p>
              <small>{{ new Date(n.created_at).toLocaleString() }}</small>
            </div>
            <button v-if="!n.is_read" class="btn small" @click="markAsRead(n.id)">อ่านแล้ว</button>
          </article>
          <p v-if="notifications.length === 0" class="hint">ไม่มีการแจ้งเตือน</p>
        </div>
      </section>

      <section v-if="activeTab === 'profile'" class="card auth">
        <h2>แก้ไขข้อมูลส่วนตัว</h2>
        <form @submit.prevent="updateProfile">
          <label>
            ชื่อ-นามสกุล
            <input v-model="profileForm.name" type="text" required />
          </label>
          <label>
            รหัสผ่านใหม่ (ปล่อยว่างหากไม่ต้องการเปลี่ยน)
            <input v-model="profileForm.password" type="password" minlength="6" />
          </label>
          <button class="btn primary" type="submit" :disabled="profileLoading">
            {{ profileLoading ? "กำลังบันทึก..." : "บันทึกการเปลี่ยนแปลง" }}
          </button>
        </form>
        <button class="btn link" @click="activeTab = 'slots'">กลับไปหน้าจอง</button>
      </section>

      <section v-if="activeTab === 'admin-machines' && isAdmin" class="card">
        <h2>จัดการเครื่องและซ่อมบำรุง</h2>
        <div class="admin-machine-grid">
          <article v-for="m in adminMachines" :key="m.id" class="machine-status-card">
            <img :src="machineVisual(m).image_url" class="machine-thumb" />
            <div class="m-info">
              <h3>{{ m.name }}</h3>
              <span class="tag" :class="m.status">{{ m.status }}</span>
              <p v-if="m.maintenance_note" class="note">🛠 {{ m.maintenance_note }}</p>
              <button class="btn" @click="machineStatusForm.id = m.id; machineStatusForm.status = m.status; machineStatusForm.maintenance_note = m.maintenance_note || ''">จัดการ</button>
            </div>
          </article>
        </div>
        
        <div v-if="machineStatusForm.id" class="modal-overlay" @click.self="machineStatusForm.id = null">
          <div class="modal card">
            <h3>อัปเดตสถานะเครื่อง</h3>
            <label>สถานะ</label>
            <select v-model="machineStatusForm.status">
              <option value="active">พร้อมใช้งาน</option>
              <option value="maintenance">ซ่อมบำรุง</option>
              <option value="broken">ชำรุด</option>
            </select>
            <label>หมายเหตุ</label>
            <textarea v-model="machineStatusForm.maintenance_note" placeholder="รายละเอียดอาการเสีย..."></textarea>
            <div class="row">
              <button class="btn primary" @click="updateMachineStatus">บันทึก</button>
              <button class="btn" @click="machineStatusForm.id = null">ยกเลิก</button>
            </div>
          </div>
        </div>
      </section>

      <div v-if="showCheckInModal && checkInTarget" class="modal-overlay" @click.self="showCheckInModal = false">
        <div class="modal card check-in-modal">
          <h2>ยืนยันการเช็คอิน</h2>
          <div class="qr-code-placeholder">
            <div class="qr-sim">
              <div class="qr-pixel"></div>
              <div class="qr-scan-line"></div>
            </div>
            <p>สแกนที่เคาน์เตอร์ยิม</p>
          </div>
          <div class="check-in-info">
            <p><strong>รอบ:</strong> {{ checkInTarget.start_time }} - {{ checkInTarget.end_time }}</p>
            <p><strong>เครื่อง:</strong> {{ checkInTarget.machine_name || "ไม่ได้ระบุ" }}</p>
          </div>
          <button class="btn primary big glow" @click="checkIn(checkInTarget.id)">ยืนยันเข้าใช้งาน</button>
          <button class="btn" @click="showCheckInModal = false">ยกเลิก</button>
        </div>
      </div>

      <footer class="footer glass" style="margin-top: 3rem; text-align: center; padding: 2rem;">
        <div class="footer-content">
          <p>© 2026 GymSlot Elite. All rights reserved.</p>
          <div class="footer-links" style="display: flex; justify-content: center; gap: 1rem; margin-top: 1rem; font-size: 0.9rem; color: #94a3b8;">
            <span>Terms of Service</span>
            <span>Privacy Policy</span>
            <span>Contact Support</span>
          </div>
        </div>
      </footer>
    </section>

    <section v-if="machinePickerOpen" class="machine-picker-overlay" @click.self="closeMachinePicker">
      <div class="machine-picker">
        <div class="picker-header">
          <h2>
            {{
              machinePickerMode === "create"
                ? "เลือกเครื่องฟิตเนสสำหรับรอบนี้"
                : "เปลี่ยนเครื่องฟิตเนสของการจอง"
            }}
          </h2>
          <button class="btn" @click="closeMachinePicker">ปิด</button>
        </div>
        <p class="hint" v-if="machineTargetSlot">
          {{ machineTargetSlot.slot_date }} · {{ machineTargetSlot.start_time }} - {{ machineTargetSlot.end_time }}
          · เหลือเลือกได้ {{ availableMachineCount }} เครื่อง
        </p>
        <div class="filter-bar">
          <label>
            โซน
            <select v-model="pickerZoneFilter">
              <option v-for="zone in pickerZoneOptions" :key="`picker-${zone}`" :value="zone">
                {{ zone === "all" ? "ทั้งหมด" : zone }}
              </option>
            </select>
          </label>
          <label>
            กล้ามเนื้อ
            <select v-model="pickerMuscleFilter">
              <option v-for="muscle in pickerMuscleOptions" :key="`picker-muscle-${muscle}`" :value="muscle">
                {{ muscle === "all" ? "ทั้งหมด" : muscle }}
              </option>
            </select>
          </label>
          <label class="search">
            ค้นหาเครื่อง
            <input v-model="pickerSearch" type="text" placeholder="ค้นหาชื่อเครื่องหรือกล้ามเนื้อ" />
          </label>
          <label>
            สถานะ
            <select v-model="pickerStatusFilter">
              <option value="all">ทั้งหมด</option>
              <option value="available">ว่าง</option>
              <option value="booked">ถูกจองแล้ว</option>
            </select>
          </label>
        </div>
        <div class="machine-grid">
          <article
            v-for="machine in filteredPickerMachines"
            :key="machine.id"
            class="machine-card selectable"
            :class="{
              selected: selectedMachineId === machine.id,
              disabled: machine.is_booked && !machine.is_selected
            }"
            @click="selectMachineInPicker(machine)"
          >
            <img :src="machine.image_url" :alt="machine.name" class="machine-photo" />
            <div class="machine-head">
              <h3>{{ machine.name }}</h3>
            </div>
            <p>{{ machine.zone }} · {{ machine.category }}</p>
            <span class="tag" :class="{ on: !machine.is_booked || machine.is_selected }">
              {{ machine.is_booked && !machine.is_selected ? "ถูกจองแล้ว" : "พร้อมใช้งาน" }}
            </span>
          </article>
        </div>
        <div class="picker-actions">
          <button class="btn" @click="closeMachinePicker">ยกเลิก</button>
          <button
            v-if="machinePickerMode === 'create'"
            class="btn"
            @click="selectedMachineId = null; bookSlotWithMachine()"
          >
            จองเฉพาะรอบ (ไม่เลือกเครื่อง)
          </button>
          <button
            v-if="machinePickerMode === 'create'"
            class="btn primary"
            :disabled="!selectedMachineId || bookingProcessing"
            @click="bookSlotWithMachine"
          >
            {{ bookingProcessing ? "กำลังจอง..." : "ยืนยันการจองพร้อมเครื่อง" }}
          </button>
          <button
            v-else
            class="btn primary"
            :disabled="!selectedMachineId || bookingProcessing"
            @click="updateMachineForBooking"
          >
            {{ bookingProcessing ? "กำลังบันทึก..." : "บันทึกเครื่องใหม่" }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>
