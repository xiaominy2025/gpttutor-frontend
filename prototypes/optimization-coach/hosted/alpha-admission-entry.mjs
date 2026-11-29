import {DynamoDBClient} from '@aws-sdk/client-dynamodb';
import {DynamoDBDocumentClient,GetCommand} from '@aws-sdk/lib-dynamodb';
import {SSMClient,GetParameterCommand} from '@aws-sdk/client-ssm';
import {createPaidAiMasterGate} from './shared/paid-ai-master.mjs';
import {abuseControls} from './platform/abuse-controls.mjs';
import {optimizationQuotaAdmission} from './platform/optimization-quota-admission.mjs';
import {dynamoStore} from './platform/store.mjs';

const table='decisiontree-alpha-staging-Data-JH4B4OFXWER5';
const parameter='/decisionnavigator-alpha/hmac-secret';

export function createOptimizationAdmission({db,ssm,now=Date.now}) {
 const store=dynamoStore(db,table,id=>({pk:'NAVIGATOR#OPTIMIZATION#'+id,sk:'STATE'}));
 const controls=abuseControls(store,{now});
 const master=createPaidAiMasterGate({readState:async({signal})=>{
  const {Item}=await db.send(new GetCommand({TableName:table,Key:{pk:'AI#CONFIG',sk:'STATE'},ConsistentRead:true,
   ProjectionExpression:'#pk,#sk,#suspended,#revision',ExpressionAttributeNames:{'#pk':'pk','#sk':'sk','#suspended':'suspended','#revision':'revision'}}),{abortSignal:signal});
  return Item?.pk==='AI#CONFIG'&&Item.sk==='STATE'?Item:null;
 }});
 let signingKey,expiry=0;
 const signingSecret=async()=>{
  if(now()<expiry)return signingKey;
  const {Parameter}=await ssm.send(new GetParameterCommand({Name:parameter,WithDecryption:true}),{abortSignal:AbortSignal.timeout(2500)});
  if(Parameter?.Name!==parameter||Parameter.Type!=='SecureString'||typeof Parameter.Value!=='string'||Parameter.Value.length<32)throw Error('Guest proof unavailable');
  signingKey=Parameter.Value;
  expiry=now()+60000;
  return signingKey;
 };
 return optimizationQuotaAdmission('alpha',{signingSecret,store,controls,master,now});
}

export const handler=createOptimizationAdmission({
 db:DynamoDBDocumentClient.from(new DynamoDBClient({region:'us-east-1',maxAttempts:1})),
 ssm:new SSMClient({region:'us-east-1',maxAttempts:1}),
});
