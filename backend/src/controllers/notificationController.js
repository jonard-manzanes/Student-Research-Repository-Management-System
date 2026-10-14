const db=require('../db/database');
const model=require('../models/notificationModel');
const validation=require('../validators/headWorkspaceValidation');
function handle(operation) { return async(req,res,next)=>{
  let connection;
  try {
    const options=operation==='list'?validation.notifications(req.query):null;
    const id=['single','displayed'].includes(operation)?validation.id(req.params.id):null;
    const claimToken=operation==='displayed'?req.body?.claimToken:null;
    if (operation==='displayed' && (typeof claimToken!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(claimToken))) {
      throw Object.assign(new Error('A valid notification claim token is required.'), { statusCode: 400 });
    }
    connection=await db.getConnection();
    await connection.beginTransaction();
    const [users]=await connection.execute('SELECT id,role,is_active FROM users WHERE id=?',[req.user.id]);
    const user=users[0];
    if(!user||!user.is_active||user.role!==req.user.role)throw Object.assign(new Error('Forbidden'),{statusCode:403});
    if (['claim','displayed'].includes(operation) && user.role!=='student') throw Object.assign(new Error('Forbidden'),{statusCode:403});
    const data=operation==='list'?await model.list(user,options,connection)
      :operation==='claim'?await model.claimAssignmentToast(user,connection)
      :operation==='displayed'?await model.markDisplayed(user,id,claimToken,connection):await model.mark(user,id,connection);
    await connection.commit();res.setHeader('Cache-Control','private, no-store');res.json({success:true,data});
  }catch(error){
    if(connection)await connection.rollback();
    if(error.statusCode)return res.status(error.statusCode).json({success:false,message:error.message});
    next(error);
  }finally{connection?.release();}
}; }
exports.list=handle('list');exports.mark=handle('single');exports.markAll=handle('all');
exports.claimAssignmentToast=handle('claim');exports.markDisplayed=handle('displayed');
