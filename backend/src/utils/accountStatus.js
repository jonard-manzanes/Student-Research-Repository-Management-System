function accountError(user) {
  if (user.account_status === 'pending') return { success: false, code: 'ACCOUNT_PENDING_APPROVAL', message: 'Your adviser account is awaiting Department Head approval.' };
  if (user.account_status === 'rejected') return { success: false, code: 'ACCOUNT_REJECTED', message: 'Your adviser account request was rejected.' + (user.rejection_reason ? ' Reason: ' + user.rejection_reason : '') };
  return null;
}
module.exports = { accountError };
