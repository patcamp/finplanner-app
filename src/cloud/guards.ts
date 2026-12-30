export function hostedAssistantAllowed(options: {
  cloudConfigured: boolean
  signedIn: boolean
  usingOwnKey: boolean
}): boolean {
  if (!options.cloudConfigured) return true
  if (options.usingOwnKey) return options.signedIn
  return options.signedIn
}

export function localModeAvailable(cloudConfigured: boolean, signedIn: boolean): boolean {
  return !cloudConfigured || !signedIn || signedIn
}
