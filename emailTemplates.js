// ─── LEAVE APPLICATION SUBMITTED ──────────────────────────────────────────────
const leaveAppliedEmployee = (data) => `
<!DOCTYPE html>
<html>
<head><style>
  body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
  .container { max-width: 600px; margin: 0 auto; padding: 20px; }
  .header { background: #1d4ed8; color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center; }
  .header h2 { margin: 0; }
  .content { background: #f9fafb; padding: 20px; border: 1px solid #e5e7eb; }
  .detail-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #e5e7eb; }
  .label { font-weight: 600; color: #6b7280; }
  .value { color: #111827; }
  .badge { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; text-transform: uppercase; }
  .badge-pending { background: #fef3c7; color: #92400e; }
  .badge-half { background: #dbeafe; color: #1d4ed8; }
  .badge-salary { background: #fef2f2; color: #991b1b; }
  .footer { text-align: center; padding: 15px; color: #9ca3af; font-size: 12px; }
</style></head>
<body>
  <div class="container">
    <div class="header">
      <h2>Leave Request Submitted</h2>
      <p style="margin:5px 0 0;opacity:0.9">Your request has been sent for approval</p>
    </div>
    <div class="content">
      <div class="detail-row"><span class="label">Employee</span><span class="value">${data.employeeName}</span></div>
      <div class="detail-row"><span class="label">Leave Type</span><span class="value">${data.leaveType}</span></div>
      <div class="detail-row"><span class="label">Date(s)</span><span class="value">${data.dateRange}</span></div>
      <div class="detail-row"><span class="label">Days</span><span class="value">${data.daysCount} day(s)</span></div>
      <div class="detail-row"><span class="label">Reason</span><span class="value">${data.reason}</span></div>
      <div class="detail-row">
        <span class="label">Status</span>
        <span class="value">
          <span class="badge badge-pending">Pending</span>
          ${data.isHalfDay ? '<span class="badge badge-half">Half Day</span>' : ''}
          ${data.isSalaryCut ? '<span class="badge badge-salary">Salary Cut</span>' : ''}
        </span>
      </div>
    </div>
    <div class="footer">This is an automated message from HR Portal. Please do not reply.</div>
  </div>
</body>
</html>
`;

// ─── LEAVE APPROVED/REJECTED TO EMPLOYEE ──────────────────────────────────────
const leaveStatusUpdateEmployee = (data) => `
<!DOCTYPE html>
<html>
<head><style>
  body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
  .container { max-width: 600px; margin: 0 auto; padding: 20px; }
  .header { color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center; }
  .header.approved { background: #22c55e; }
  .header.rejected { background: #ef4444; }
  .header h2 { margin: 0; }
  .content { background: #f9fafb; padding: 20px; border: 1px solid #e5e7eb; }
  .detail-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #e5e7eb; }
  .label { font-weight: 600; color: #6b7280; }
  .value { color: #111827; }
  .reason-box { background: #fefce8; border: 1px solid #fde68a; border-radius: 8px; padding: 12px; margin-top: 15px; }
  .footer { text-align: center; padding: 15px; color: #9ca3af; font-size: 12px; }
</style></head>
<body>
  <div class="container">
    <div class="header ${data.status}">
      <h2>Leave ${data.status === 'approved' ? 'Approved ✅' : 'Rejected ❌'}</h2>
    </div>
    <div class="content">
      <div class="detail-row"><span class="label">Leave Type</span><span class="value">${data.leaveType}</span></div>
      <div class="detail-row"><span class="label">Date(s)</span><span class="value">${data.dateRange}</span></div>
      <div class="detail-row"><span class="label">Days</span><span class="value">${data.daysCount} day(s)</span></div>
      ${data.rejectionReason ? `<div class="reason-box"><strong>Rejection Reason:</strong><br>${data.rejectionReason}</div>` : ''}
    </div>
    <div class="footer">This is an automated message from HR Portal.</div>
  </div>
</body>
</html>
`;

// ─── NEW LEAVE REQUEST TO ADMIN ───────────────────────────────────────────────
const leaveAppliedAdmin = (data) => `
<!DOCTYPE html>
<html>
<head><style>
  body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
  .container { max-width: 600px; margin: 0 auto; padding: 20px; }
  .header { background: #f59e0b; color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center; }
  .header h2 { margin: 0; }
  .content { background: #f9fafb; padding: 20px; border: 1px solid #e5e7eb; }
  .detail-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #e5e7eb; }
  .label { font-weight: 600; color: #6b7280; }
  .value { color: #111827; }
  .cta { text-align: center; margin-top: 20px; }
  .cta a { background: #1d4ed8; color: white; padding: 10px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; }
  .footer { text-align: center; padding: 15px; color: #9ca3af; font-size: 12px; }
</style></head>
<body>
  <div class="container">
    <div class="header">
      <h2>New Leave Request</h2>
      <p style="margin:5px 0 0;opacity:0.9">${data.employeeName} has applied for leave</p>
    </div>
    <div class="content">
      <div class="detail-row"><span class="label">Employee</span><span class="value">${data.employeeName}</span></div>
      <div class="detail-row"><span class="label">Type</span><span class="value">${data.leaveType} ${data.isHalfDay ? '(Half Day)' : ''}</span></div>
      <div class="detail-row"><span class="label">Date(s)</span><span class="value">${data.dateRange}</span></div>
      <div class="detail-row"><span class="label">Days</span><span class="value">${data.daysCount} day(s)</span></div>
      <div class="detail-row"><span class="label">Reason</span><span class="value">${data.reason}</span></div>
      ${data.isSalaryCut ? '<div class="detail-row"><span class="label">⚠️ Salary Cut</span><span class="value" style="color:#991b1b">Balance exhausted</span></div>' : ''}
    </div>
    <div class="cta">
      <a href="${process.env.FRONTEND_URL}/leaves">Review in HR Portal</a>
    </div>
    <div class="footer">This is an automated message from HR Portal.</div>
  </div>
</body>
</html>
`;

// ─── CONTRACT EXPIRY REMINDER ─────────────────────────────────────────────────
const contractExpiryReminder = (data) => `
<!DOCTYPE html>
<html>
<head><style>
  body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
  .container { max-width: 600px; margin: 0 auto; padding: 20px; }
  .header { background: #f59e0b; color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center; }
  .header h2 { margin: 0; }
  .header p { margin: 5px 0 0; opacity: 0.9; font-size: 14px; }
  .content { background: #f9fafb; padding: 20px; border: 1px solid #e5e7eb; }
  .warning { background: #fef3c7; border: 1px solid #fde68a; border-radius: 8px; padding: 12px; margin-bottom: 15px; color: #92400e; }
  .detail-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #e5e7eb; }
  .label { font-weight: 600; color: #6b7280; }
  .value { color: #111827; }
  .footer { text-align: center; padding: 15px; color: #9ca3af; font-size: 12px; }
</style></head>
<body>
  <div class="container">
    <div class="header">
      <h2>⚠️ Contract Expiry Reminder</h2>
      <p>Contract ending in ${data.monthsRemaining} month(s)</p>
    </div>
    <div class="content">
      <div class="warning">
        <strong>Attention:</strong> The following employee's contract is expiring soon. Please take necessary action.
      </div>
      <div class="detail-row"><span class="label">Employee</span><span class="value">${data.employeeName}</span></div>
      <div class="detail-row"><span class="label">Email</span><span class="value">${data.email}</span></div>
      <div class="detail-row"><span class="label">Employee Type</span><span class="value">${data.employeeType}</span></div>
      <div class="detail-row"><span class="label">Contract Start</span><span class="value">${data.contractStart}</span></div>
      <div class="detail-row"><span class="label">Contract End</span><span class="value" style="color:#ef4444;font-weight:700">${data.contractEnd}</span></div>
      <div class="detail-row"><span class="label">Days Remaining</span><span class="value" style="color:#ef4444;font-weight:700">${data.daysRemaining} days</span></div>
    </div>
    <div class="footer">This is an automated reminder from HR Portal.</div>
  </div>
</body>
</html>
`;

module.exports = {
    leaveAppliedEmployee,
    leaveStatusUpdateEmployee,
    leaveAppliedAdmin,
    contractExpiryReminder
};