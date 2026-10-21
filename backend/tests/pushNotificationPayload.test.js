const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const service=require('../src/services/pushNotificationService');
const db=require('../src/db/database');
after(()=>db.end());
test('closed-app alerts contain visible content, high priority and routing data for recipient devices',()=>{
 const messages=service.buildMessages([{id:1,user_id:7,title:'Revision requested',message:'Review the feedback',manuscript_id:41}],[{user_id:7,token:'ExponentPushToken[device]'}, {user_id:8,token:'ExponentPushToken[other]'}]);
 assert.equal(messages.length,1); assert.equal(messages[0].priority,'high'); assert.equal(messages[0].channelId,'default');
 assert.equal(messages[0].sound,'default'); assert.equal(messages[0].title,'Revision requested');
 assert.deepEqual(messages[0].data,{notificationId:1,manuscriptId:41});
});
