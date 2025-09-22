import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, debounceTime, takeUntil } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

import {
  SelfAppDisclosureConfig,
  countryCodes,
  SelfAppBuilder,
  type Country3LetterCode,
  type SelfApp,
  SelfQRcodeComponent
} from '@selfxyz/qrcode-angular';

import { ApiService, VerifyRequest, VerifyResponse } from '../../services/api.service';

@Component({
  selector: 'app-playground',
  standalone: true,
  imports: [
    CommonModule, 
    FormsModule,
    SelfQRcodeComponent
  ],
  templateUrl: './playground.component.html',
  styleUrls: ['./playground.component.css']
})
export class PlaygroundComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private disclosuresSubject$ = new Subject<SelfAppDisclosureConfig>();

  userId: string | null = null;
  savingOptions = false;
  selfApp: SelfApp | null = null;
  selfAppDual: SelfApp | null = null; // SelfApp for dual verification
  healthStatus: {status: string, message: string} = {status: 'unknown', message: 'Not checked'};
  
  // Dual verification results
  dualResults: any = null;
  isDualMode = true; // Enable dual verification mode by default
  isTestingGo = false;
  

  disclosures: SelfAppDisclosureConfig = {
    // DG1 disclosures
    issuing_state: false,
    name: false,
    nationality: true,
    date_of_birth: false,
    passport_number: false,
    gender: false,
    expiry_date: false,
    // Custom checks
    minimumAge: 18,
    excludedCountries: ['IRN', 'IRQ', 'PRK', 'RUS', 'SYR', 'VEN'] as any,
    ofac: true,
  };

  showCountryModal = false;
  selectedCountries: Country3LetterCode[] = ['IRN', 'IRQ', 'PRK', 'RUS', 'SYR', 'VEN'] as any;

  countrySelectionError: string | null = null;
  searchQuery = '';

  constructor(private apiService: ApiService) {}

  ngOnInit(): void {
    this.userId = uuidv4();
    console.log('Generated userId:', this.userId);
    
    this.buildSelfApp();
    this.buildSelfAppForDual();

    console.log('After building apps:', {
      selfApp: this.selfApp,
      selfAppDual: this.selfAppDual
    });

    // Save options to Go backend for dynamic configuration
    this.saveOptionsToServer();

    // Subscribe to health status updates
    this.apiService.getHealthStatus().subscribe(status => {
      this.healthStatus = status;
    });

    // Set up debounced saving
    this.disclosuresSubject$
      .pipe(
        debounceTime(500),
        takeUntil(this.destroy$)
      )
      .subscribe(() => {
        if (this.userId) {
          // Save updated options to Go backend
          this.saveOptionsToServer();
        }
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onAgeChange(event: Event): void {
    const target = event.target as HTMLInputElement;
    const newAge = parseInt(target.value);
    this.disclosures = { ...this.disclosures, minimumAge: newAge };
    this.buildSelfApp();
    this.buildSelfAppForDual();
    this.disclosuresSubject$.next(this.disclosures);
  }

  onCheckboxChange(field: keyof SelfAppDisclosureConfig): void {
    this.disclosures = {
      ...this.disclosures,
      [field]: !this.disclosures[field]
    };
    this.buildSelfApp();
    this.buildSelfAppForDual();
    this.disclosuresSubject$.next(this.disclosures);
  }

  onCountryToggle(country: string): void {
    const countryCode = country as Country3LetterCode;
    if (this.selectedCountries.includes(countryCode)) {
      this.countrySelectionError = null;
      this.selectedCountries = this.selectedCountries.filter(c => c !== countryCode);
    } else {
      if (this.selectedCountries.length >= 40) {
        this.countrySelectionError = 'Maximum 40 countries can be excluded';
        return;
      }
      this.selectedCountries = [...this.selectedCountries, countryCode];
    }
  }

  isCountrySelected(country: string): boolean {
    return this.selectedCountries.includes(country as Country3LetterCode);
  }

  saveCountrySelection(): void {
    const codes = this.selectedCountries.map(countryName => {
      const entry = Object.entries(countryCodes).find(([_, name]) => name === countryName);
      return entry ? entry[0] : countryName.substring(0, 3).toUpperCase();
    }) as Country3LetterCode[];

    this.disclosures = { ...this.disclosures, excludedCountries: this.selectedCountries as any };
    this.showCountryModal = false;
    this.buildSelfApp();
    this.buildSelfAppForDual();
    this.disclosuresSubject$.next(this.disclosures);
  }

  get filteredCountries() {
    return Object.entries(countryCodes).filter(([_, country]) =>
      (country as string).toLowerCase().includes(this.searchQuery.toLowerCase())
    );
  }

  private buildSelfApp(): void {
    if (!this.userId) return;

    // Create SelfApp object using SelfAppBuilder like in React version
    const app = new SelfAppBuilder({
      appName: "Self Playground",
      scope: "self-playground",
      endpoint: "http://localhost:3001/api/verify",
      endpointType: "staging_https",
      logoBase64: "https://i.imgur.com/Rz8B3s7.png",
      userId: this.userId,
      disclosures: {
        ...this.disclosures,
        minimumAge: this.disclosures.minimumAge && this.disclosures.minimumAge > 0 
          ? this.disclosures.minimumAge 
          : undefined,
      },
      version: 2,
      userDefinedData: "hello from the playground",
      devMode: false,
    } as Partial<SelfApp>).build();
    
    this.selfApp = app;
    console.log("selfApp built:", this.selfApp);
    console.log("selfApp keys:", Object.keys(this.selfApp));
    console.log("selfApp type:", typeof this.selfApp);
  }


  private buildSelfAppForDual(): void {
    if (!this.userId) return;

    // Create SelfApp for Go backend verification (actual dual verification)
    const app = new SelfAppBuilder({
      appName: "Self Playground (Go Backend)",
      scope: "self-playground-go", // Different scope for Go backend
      endpoint: "http://localhost:8081/api/verify", // Go backend direct
      endpointType: "staging_https",
      logoBase64: "https://i.imgur.com/Rz8B3s7.png",
      userId: this.userId,
      disclosures: {
        // Use current UI settings for Go backend verification
        ...this.disclosures,
        minimumAge: this.disclosures.minimumAge && this.disclosures.minimumAge > 0 
          ? this.disclosures.minimumAge 
          : undefined,
      },
      version: 2,
      userDefinedData: "go-backend-verification", // Marker for Go backend
      devMode: false,
    } as Partial<SelfApp>).build();
    
    this.selfAppDual = app;
    console.log("selfAppDual built for Go backend:", this.selfAppDual);
  }

  private async saveOptionsToServer(): Promise<void> {
    if (!this.userId || this.savingOptions) return;

    this.savingOptions = true;
    try {
      const optionsPayload = {
        minimumAge: this.disclosures.minimumAge && this.disclosures.minimumAge > 0 
          ? this.disclosures.minimumAge 
          : undefined,
        excludedCountries: this.disclosures.excludedCountries,
        ofac: this.disclosures.ofac,
        issuing_state: this.disclosures.issuing_state,
        name: this.disclosures.name,
        nationality: this.disclosures.nationality,
        date_of_birth: this.disclosures.date_of_birth,
        passport_number: this.disclosures.passport_number,
        gender: this.disclosures.gender,
        expiry_date: this.disclosures.expiry_date
      };

      // Save to Go backend (localhost:8081)
      const goResponse = await this.apiService.saveOptions({
        userId: this.userId,
        options: optionsPayload
      }).toPromise();

      // Also save to TypeScript backend (ngrok tunnel) for dual verification
      try {
        await this.apiService.saveOptionsToTS({
          userId: this.userId,
          options: optionsPayload
        }).toPromise();
      } catch (tsError) {
        console.log('TypeScript backend save failed (expected if not running):', tsError);
      }

      console.log("saved options to both backends", goResponse);
    } catch (error) {
      console.error('Error saving options:', error);
      // Only show alert if it's a user-facing error
      if (error instanceof Error && error.message) {
        alert(error.message);
      } else {
        alert('Failed to save verification options. Please try again.');
      }
    } finally {
      this.savingOptions = false;
    }
  }

  onSuccess(): void {
    console.log('Verification successful');
  }

  onError(data: { error_code?: string; reason?: string }): void {
    console.error('Error generating QR code', data);
  }

  // Go verification handlers
  onGoSuccess(): void {
    console.log('Go verification successful');
  }

  onGoError(data: { error_code?: string; reason?: string }): void {
    console.error('Error with Go verification', data);
  }

  // Dual verification handlers
  onDualSuccess(): void {
    console.log('Dual verification successful - will show results from TypeScript backend');
    console.log('Note: Go backend comparison would require ngrok tunnel to work with Self SDK');
    
    // For now, just simulate dual results showing TS success and Go unavailable
    this.dualResults = {
      status: 'success',
      message: 'Verification completed',
      typescriptResult: {
        status: 'success',
        result: true,
        message: 'TypeScript backend verification successful'
      },
      goResult: {
        status: 'info',
        result: false,
        message: 'Go backend requires ngrok tunnel (localhost not allowed by Self SDK)'
      },
      timestamp: new Date().toISOString()
    };
  }

  onDualError(data: { error_code?: string; reason?: string }): void {
    console.error('Error with dual verification', data);
  }

  // Helper methods for displaying results
  getResultClass(result: any): string {
    if (!result) return 'bg-gray-100';
    const status = this.getResultStatus(result);
    if (status === 'success') return 'bg-green-100 border-green-200';
    if (status === 'error') return 'bg-red-100 border-red-200';
    return 'bg-yellow-100 border-yellow-200';
  }

  getResultStatus(result: any): string {
    return result?.status || 'unknown';
  }

  getResultValue(result: any): string {
    if (result?.result !== undefined) {
      return result.result ? 'Success' : 'Failed';
    }
    return 'Unknown';
  }

  getResultMessage(result: any): string {
    return result?.message || '';
  }

  // Start polling for verification results
  private startResultPolling(): void {
    console.log('Starting result polling...');
    
    // Poll every 2 seconds for up to 30 seconds
    const pollInterval = 2000;
    const maxPolls = 15;
    let pollCount = 0;
    
    const pollForResults = () => {
      if (pollCount >= maxPolls) {
        console.log('Polling timeout - no results received');
        return;
      }
      
      pollCount++;
      console.log(`Polling attempt ${pollCount}/${maxPolls}`);
      
      this.apiService.getLatestResults().subscribe({
        next: (results) => {
          console.log('Received results:', results);
          this.dualResults = results;
        },
        error: (error) => {
          console.log('No results yet, continuing to poll...', error.status);
          if (error.status === 404) {
            // No results yet, continue polling
            setTimeout(pollForResults, pollInterval);
          }
        }
      });
    };
    
    // Start polling immediately
    pollForResults();
  }

  // Test Go backend directly with mock data
  testGoBackendDirect(): void {
    this.isTestingGo = true;
    
    const mockVerifyRequest: VerifyRequest = {
      attestationId: 1,
      proof: { mock: 'proof' },
      publicSignals: ['mock', 'signals'],
      userContextData: 'test-context'
    };

    this.apiService.verifyWithGo(mockVerifyRequest).subscribe({
      next: (response) => {
        console.log('Go backend direct test response:', response);
        
        // Update dual results to show comparison
        this.dualResults = {
          status: 'success',
          message: 'Backend comparison completed',
          typescriptResult: {
            status: 'info',
            result: false,
            message: 'TypeScript backend not tested (use QR code above)'
          },
          goResult: response,
          timestamp: new Date().toISOString()
        };
        
        this.isTestingGo = false;
      },
      error: (error) => {
        console.error('Go backend direct test error:', error);
        
        this.dualResults = {
          status: 'error',
          message: 'Backend comparison completed with errors',
          typescriptResult: {
            status: 'info',
            result: false,
            message: 'TypeScript backend not tested (use QR code above)'
          },
          goResult: {
            status: 'error',
            result: false,
            message: error.message || 'Go backend connection failed'
          },
          timestamp: new Date().toISOString()
        };
        
        this.isTestingGo = false;
      }
    });
  }


  // Health check methods
  checkHealth(): void {
    this.apiService.checkHealthStatus();
  }

  getHealthStatusColor(): string {
    switch (this.healthStatus.status) {
      case 'healthy': return 'text-green-600';
      case 'error': return 'text-red-600';
      default: return 'text-gray-600';
    }
  }

  getHealthStatusIcon(): string {
    switch (this.healthStatus.status) {
      case 'healthy': return '🟢';
      case 'error': return '🔴';
      default: return '🟡';
    }
  }

  trackByCountry(index: number, item: [string, unknown]): string {
    return item[0];
  }
}
