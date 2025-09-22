package config

import (
	"context"
	"fmt"
	"sync"
	"time"

	self "github.com/selfxyz/self/sdk/sdk-go"
	"github.com/selfxyz/self/sdk/sdk-go/common"
)

// SelfAppDisclosureConfig matches TypeScript interface for disclosure options
type SelfAppDisclosureConfig struct {
	MinimumAge        *int                        `json:"minimumAge,omitempty"`
	Ofac              *bool                       `json:"ofac,omitempty"`
	ExcludedCountries []common.Country3LetterCode `json:"excludedCountries,omitempty"`
	IssuingState      *bool                       `json:"issuing_state,omitempty"`
	Name              *bool                       `json:"name,omitempty"`
	Nationality       *bool                       `json:"nationality,omitempty"`
	DateOfBirth       *bool                       `json:"date_of_birth,omitempty"`
	PassportNumber    *bool                       `json:"passport_number,omitempty"`
	Gender            *bool                       `json:"gender,omitempty"`
	ExpiryDate        *bool                       `json:"expiry_date,omitempty"`
}

// OptionStore represents a stored option with expiration
type OptionStore struct {
	Data   string    `json:"data"`
	Expiry time.Time `json:"expiry"`
}

// InMemoryConfigStore provides in-memory storage for configurations and options
type InMemoryConfigStore struct {
	mu      sync.RWMutex
	configs map[string]SelfAppDisclosureConfig
	options map[string]OptionStore
}

// NewInMemoryConfigStore creates a new in-memory config store
func NewInMemoryConfigStore() *InMemoryConfigStore {
	return &InMemoryConfigStore{
		configs: make(map[string]SelfAppDisclosureConfig),
		options: make(map[string]OptionStore),
	}
}

// GetActionId implements the ConfigStore interface
func (store *InMemoryConfigStore) GetActionId(ctx context.Context, userIdentifier string, userDefinedData string) (string, error) {
	return userIdentifier, nil
}

// SetConfig implements the ConfigStore interface
func (store *InMemoryConfigStore) SetConfig(ctx context.Context, id string, config self.VerificationConfig) (bool, error) {
	// This method is required by the interface but not used in our implementation
	// The SDK will call GetConfig() to retrieve configurations
	return true, nil
}

// SetDisclosureConfig stores SelfAppDisclosureConfig for internal use
func (store *InMemoryConfigStore) SetDisclosureConfig(ctx context.Context, id string, config SelfAppDisclosureConfig) (bool, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	_, existed := store.configs[id]
	store.configs[id] = config
	return !existed, nil
}

// GetConfig implements the ConfigStore interface and returns self.VerificationConfig
func (store *InMemoryConfigStore) GetConfig(ctx context.Context, id string) (self.VerificationConfig, error) {
	// Check if we have a pre-stored config for this ID
	store.mu.RLock()
	config, exists := store.configs[id]
	store.mu.RUnlock()

	if exists {
		// Convert SelfAppDisclosureConfig to self.VerificationConfig
		verificationConfig := self.VerificationConfig{
			MinimumAge:        0,     // Default value
			Ofac:              false, // Default value
			ExcludedCountries: config.ExcludedCountries,
		}

		// Set MinimumAge if provided
		if config.MinimumAge != nil {
			verificationConfig.MinimumAge = *config.MinimumAge
		}

		// Set Ofac if provided
		if config.Ofac != nil {
			verificationConfig.Ofac = *config.Ofac
		}

		return verificationConfig, nil
	}

	// Panic if no config found - matches expected behavior
	panic(fmt.Sprintf("Configuration not found for user: %s", id))
}

// GetDisclosureConfig returns the raw SelfAppDisclosureConfig if it exists for the given ID
func (store *InMemoryConfigStore) GetDisclosureConfig(ctx context.Context, id string) (SelfAppDisclosureConfig, error) {
	// Check if we have a pre-stored config for this ID
	store.mu.RLock()
	config, exists := store.configs[id]
	store.mu.RUnlock()

	if exists {
		return config, nil
	}

	// Panic if no config found
	panic(fmt.Sprintf("Disclosure configuration not found for user: %s", id))
}

// SetWithExpiration stores data with expiration time
func (store *InMemoryConfigStore) SetWithExpiration(ctx context.Context, key string, value string, expiration time.Duration) error {
	store.mu.Lock()
	defer store.mu.Unlock()

	store.options[key] = OptionStore{
		Data:   value,
		Expiry: time.Now().Add(expiration),
	}
	return nil
}

// GetWithExpiration retrieves data if not expired, returns empty string if expired or not found
func (store *InMemoryConfigStore) GetWithExpiration(ctx context.Context, key string) (string, error) {
	store.mu.RLock()
	defer store.mu.RUnlock()

	option, exists := store.options[key]
	if !exists {
		return "", nil // Not found, return empty string (similar to Redis behavior)
	}

	// Check if expired
	if time.Now().After(option.Expiry) {
		// Clean up expired entry
		delete(store.options, key)
		return "", nil // Expired, return empty string
	}

	return option.Data, nil
}

// Close cleans up resources (no-op for in-memory store)
func (store *InMemoryConfigStore) Close() error {
	return nil
}

// Global instance for the API
var globalConfigStore = NewInMemoryConfigStore()

// NewKVConfigStoreFromEnv creates a new config store (in-memory version)
func NewKVConfigStoreFromEnv() (*InMemoryConfigStore, error) {
	return globalConfigStore, nil
}
