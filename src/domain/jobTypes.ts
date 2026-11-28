import type { BackupConfig, ControlConfig, ServiceConfig, SourceConfig, TargetConfig, ToolConfig } from './types.js';

export type JobId = 'production-data' | 'revision-archive';

export interface QuiescedCaptureConfig {
  strategy: 'quiesced';
  socket: string;
  token_file: string;
  max_pause_seconds: number;
  archive_references?: boolean;
  tenant_purge_references?: boolean;
}

export interface BackupJobConfig {
  id: JobId;
  interval_seconds: number;
  sources: SourceConfig[];
  targets: TargetConfig[];
  restore_test?: BackupConfig['restore_test'];
  consistency?: QuiescedCaptureConfig;
}

export interface EnabledArchiveConfig {
  enabled: true;
  root: string;
  socket: string;
  max_unprotected_age_seconds: number;
  recovery?: { directory: string; target_id: string; ttl_seconds: number; max_requests: number };
  clients: Array<{ id: string; token_file: string; tenants: string[] }>;
}

export interface BackupServiceConfig {
  schema: 'isy.backup.config/v2';
  deployment: string;
  environment: string;
  state_directory: string;
  staging_directory: string;
  tools?: ToolConfig;
  service?: Omit<ServiceConfig, 'backup_interval_seconds'>;
  control?: ControlConfig;
  archive?: { enabled: false } | EnabledArchiveConfig;
  tenant_purge_api?: {enabled:false}|{enabled:true;socket:string;clients:EnabledArchiveConfig['clients']};
  jobs: BackupJobConfig[];
}

export interface LoadedServiceConfig {
  config: BackupConfig | BackupServiceConfig;
  sha256: string;
}
