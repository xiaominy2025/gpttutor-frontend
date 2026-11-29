import { writeFileSync } from 'node:fs';

const account = '771049112957';
const region = 'us-east-1';
const api = '8qmgd1ghdi';
const table = 'decisiontree-alpha-staging-Data-JH4B4OFXWER5';
const admission = '/internal/coaches/optimization/ai';
const advisor = '/api/platform/optimization/management-perspective';
const apiArn = route => `arn:aws:execute-api:${region}:${account}:${api}/$default/POST${route}`;
const parameter = name => `arn:aws:ssm:${region}:${account}:parameter/decisionnavigator-alpha/${name}`;
const tableArn = `arn:aws:dynamodb:${region}:${account}:table/${table}`;
const allow = (Action, Resource, Condition) => ({ Effect: 'Allow', Action, Resource, ...(Condition && { Condition }) });
const leadingKeys = (operator, key) => ({
  [`ForAllValues:${operator}`]: { 'dynamodb:LeadingKeys': [key] },
  Null: { 'dynamodb:LeadingKeys': 'false' },
});
const ref = Ref => ({ Ref });
const get = (item, attr) => ({ 'Fn::GetAtt': [item, attr] });
const resources = {};

function addFunction(id, { name, role, handler, statements, route, auth, timeout, environment }) {
  const logGroup = '/aws/lambda/' + name;
  resources[id + 'Logs'] = { Type: 'AWS::Logs::LogGroup', Properties: { LogGroupName: logGroup, RetentionInDays: 14 } };
  resources[id + 'Role'] = { Type: 'AWS::IAM::Role', Properties: {
    RoleName: role,
    AssumeRolePolicyDocument: { Version: '2012-10-17', Statement: [
      { Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' },
    ] },
    Policies: [{ PolicyName: role + '-scoped', PolicyDocument: { Version: '2012-10-17', Statement: [
      ...statements,
      allow(['logs:CreateLogStream', 'logs:PutLogEvents'], `arn:aws:logs:${region}:${account}:log-group:${logGroup}:log-stream:*`),
    ] } }],
  } };
  resources[id] = { Type: 'AWS::Lambda::Function', DependsOn: id + 'Logs', Properties: {
    FunctionName: name, Handler: handler, Runtime: 'nodejs22.x', Role: get(id + 'Role', 'Arn'),
    Timeout: timeout, MemorySize: 256,
    Code: { S3Bucket: ref('ArtifactBucket'), S3Key: ref('ArtifactKey') },
    ...(environment && { Environment: { Variables: environment } }),
  } };
  resources[id + 'Permission'] = { Type: 'AWS::Lambda::Permission', Properties: {
    FunctionName: ref(id), Action: 'lambda:InvokeFunction', Principal: 'apigateway.amazonaws.com',
    SourceArn: apiArn(route), SourceAccount: account,
  } };
  resources[id + 'Integration'] = { Type: 'AWS::ApiGatewayV2::Integration', Properties: {
    ApiId: api, IntegrationType: 'AWS_PROXY', IntegrationUri: get(id, 'Arn'), PayloadFormatVersion: '2.0',
    TimeoutInMillis: Math.min((timeout + 4) * 1000, 29000),
  } };
  resources[id + 'Route'] = { Type: 'AWS::ApiGatewayV2::Route', DependsOn: id + 'Permission', Properties: {
    ApiId: api, RouteKey: 'POST ' + route, AuthorizationType: auth,
    Target: { 'Fn::Join': ['/', ['integrations', ref(id + 'Integration')]] },
  } };
}

addFunction('Admission', {
  name: 'optimization-alpha-admission', role: 'optimization-alpha-admission-runtime',
  handler: 'alpha-admission-entry.handler', route: admission, auth: 'AWS_IAM', timeout: 15,
  statements: [
    allow('ssm:GetParameter', parameter('hmac-secret')),
    allow('dynamodb:GetItem', tableArn, leadingKeys('StringEquals', 'AI#CONFIG')),
    allow(['dynamodb:GetItem', 'dynamodb:PutItem'], tableArn, leadingKeys('StringLike', 'NAVIGATOR#OPTIMIZATION#*')),
  ],
});
addFunction('Advisor', {
  name: 'optimization-alpha-api', role: 'optimization-alpha-runtime',
  handler: 'alpha-advisor-entry.handler', route: advisor, auth: 'NONE', timeout: 28,
  environment: { OPTIMIZATION_QUOTA_MODE: ref('AdvisorMode') },
  statements: [allow('ssm:GetParameter', parameter('openai-api-key')), allow('execute-api:Invoke', apiArn(admission))],
});
const template = {
  AWSTemplateFormatVersion: '2010-09-09',
  Description: 'Optimization Coach independent Alpha AI runtime and IAM admission routes',
  Parameters: {
    ArtifactBucket: { Type: 'String' },
    ArtifactKey: { Type: 'String' },
    AdvisorMode: { Type: 'String', Default: 'off', AllowedValues: ['off', 'probe', 'live'] },
  },
  Resources: resources,
};
writeFileSync(process.argv[2], JSON.stringify(template, null, 2) + '\n');
