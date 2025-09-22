import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, BehaviorSubject } from 'rxjs';
import { SelfAppDisclosureConfig } from '@selfxyz/qrcode-angular';

export interface SaveOptionsRequest {
  userId: string;
  options: SelfAppDisclosureConfig;
}

export interface SaveOptionsResponse {
  message: string;
  userId?: string;
  savedAt?: string;
}

export interface HealthResponse {
  status: string;
  message: string;
  timestamp: string;
  version: string;
}

export interface VerifyRequest {
  attestationId: any;
  proof: any;
  publicSignals: any;
  userContextData: any;
  userId?: string;
}

export interface VerifyResponse {
  status: string;
  result: boolean;
  message?: string;
  details?: any;
  credentialSubject?: any;
  verificationOptions?: any;
}

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private baseUrl = 'http://localhost:8081';
  private healthStatus$ = new BehaviorSubject<{status: string, message: string}>({status: 'unknown', message: 'Not checked'});

  constructor(private http: HttpClient) {
    this.checkHealthStatus();
  }

  // Health check endpoint
  checkHealth(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(`${this.baseUrl}/health`);
  }

  // Get health status as observable
  getHealthStatus() {
    return this.healthStatus$.asObservable();
  }

  // Check and update health status
  checkHealthStatus() {
    this.checkHealth().subscribe({
      next: (response) => {
        this.healthStatus$.next({status: 'healthy', message: `Server is ${response.status}`});
      },
      error: (error) => {
        this.healthStatus$.next({status: 'error', message: 'Server unreachable'});
      }
    });
  }

  //todo change base.url with ngrok
  saveOptions(request: SaveOptionsRequest): Observable<SaveOptionsResponse> {
    return this.http.post<SaveOptionsResponse>(`${this.baseUrl}/api/saveOptions`, request);
  }

  // Save options to TypeScript backend on localhost
  saveOptionsToTS(request: SaveOptionsRequest): Observable<SaveOptionsResponse> {
    return this.http.post<SaveOptionsResponse>(`http://localhost:3001/api/saveOptions`, request);
  }

  // Go verify endpoint - uses fixed config, no dependency on saveOptions
  verifyWithGo(request: VerifyRequest): Observable<VerifyResponse> {
    return this.http.post<VerifyResponse>(`${this.baseUrl}/api/verify`, request);
  }

  // Get latest verification results
  getLatestResults(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/api/latest-results`);
  }
}
