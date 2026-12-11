export * from './agent-location/agent-location-api.service';
import { AgentLocationApiService } from './agent-location/agent-location-api.service';
export * from './agent-status/agent-status-api.service';
import { AgentStatusApiService } from './agent-status/agent-status-api.service';
export * from './applicant-profile/applicant-profile-api.service';
import { ApplicantProfileApiService } from './applicant-profile/applicant-profile-api.service';
export * from './deliveries/deliveries-api.service';
import { DeliveriesApiService } from './deliveries/deliveries-api.service';
export const APIS = [AgentLocationApiService, AgentStatusApiService, ApplicantProfileApiService, DeliveriesApiService];
