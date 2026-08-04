import axios from 'axios';

const API = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:5000/api',
});

API.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

API.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export const loginApi        = d => API.post('/auth/login', d);
export const logoutApi       = () => API.post('/auth/logout');
export const getMeApi        = () => API.get('/auth/me');
export const changePasswordApi = d => API.put('/auth/change-password', d);

export const getEmployeesApi       = ()      => API.get('/employees');
export const getEmployeeByIdApi    = id      => API.get(`/employees/${id}`);
export const createEmployeeApi     = d       => API.post('/employees', d);
export const updateEmployeeApi     = (id, d) => API.put(`/employees/${id}`, d);
export const deleteEmployeeApi     = id      => API.delete(`/employees/${id}`);
export const getEmployeeProfileApi = ()      => API.get('/employees/profile');

export const markAttendanceApi     = d       => API.post('/attendance', d);
export const getAttendanceLogsApi  = p       => API.get('/attendance/logs', { params: p });
export const getAttendanceStatsApi = p       => API.get('/attendance/stats', { params: p });
export const getTodayAttendanceApi = ()      => API.get('/attendance/today');

export const applyLeaveApi         = d       => API.post('/leaves/apply', d);
export const getLeaveRequestsApi   = p       => API.get('/leaves/requests', { params: p });
export const processLeaveApi       = (id, d) => API.put(`/leaves/requests/${id}/process`, d);export const getLeaveBalanceApi    = p       => API.get('/leaves/balance', { params: p });
export const updateLeaveBalanceApi = d       => API.put('/leaves/balance', d);
// Add this to your services/api.js file
export const getTodayAttendanceStatusApi = (employeeId) => {
    return API.get(`/attendance/today-status/${employeeId}`);
};
export const calculateDailyHoursApi = (data) => API.post('/attendance/hours/calculate', data);
export const getDailyHoursApi = (params) => API.get('/attendance/hours/daily', { params });
export const getMonthlyHoursSummaryApi = (params) => API.get('/attendance/hours/monthly-summary', { params });
export const updateMonthlyHoursTargetApi = (data) => API.put('/attendance/hours/monthly-target', data);

// ✅ Add checkout API
export const markCheckoutApi = (data) => {
    return API.post('/attendance/checkout', data);
};

// Leave Templates
export const getLeaveTemplatesApi   = ()      => API.get('/leave-templates');
export const createLeaveTemplateApi = (d)     => API.post('/leave-templates', d);
export const updateLeaveTemplateApi = (id, d) => API.put(`/leave-templates/${id}`, d);
export const deleteLeaveTemplateApi = (id)    => API.delete(`/leave-templates/${id}`);
export const runYearEndCarryForwardApi = (d)  => API.post('/leave-templates/carry-forward', d);
export const getMyMonthlyHoursApi = (params) => API.get('/attendance/hours/my-monthly', { params });
// Working Days
export const getEmployeeWorkingDaysApi = (employeeId) => API.get(`/attendance/working-days/${employeeId}`);
export const checkWorkingDayApi = (employeeId) => API.get(`/attendance/check-working-day/${employeeId}`);
export const getSubAdminsApi        = ()      => API.get('/sub-admins');
export const getSubAdminByIdApi     = (id)    => API.get(`/sub-admins/${id}`);
export const createSubAdminApi      = (d)     => API.post('/sub-admins', d);
export const updateSubAdminApi      = (id, d) => API.put(`/sub-admins/${id}`, d);
export const deleteSubAdminApi      = (id)    => API.delete(`/sub-admins/${id}`);
 export const getEmployeeBalanceDetailApi = (params) => API.get('/leaves/balance/detail', { params });
 export const resetLeaveBalanceApi = (data) => API.post('/leaves/balance/reset', data);
// Sub-admin fetches own permissions after login
export const getMyPermissionsApi    = ()      => API.get('/sub-admins/my-permissions');
export const getCompanySettingsApi = () => API.get('/settings');
export const updateCompanySettingsApi = (data) => API.put('/settings', data);
export const getLateStatsApi = (params) => API.get('/attendance/late-stats', { params });