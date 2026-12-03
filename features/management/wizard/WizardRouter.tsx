'use client';

import React from 'react';
import { WizardView } from './WizardView';
import { WizardProspectionView } from './WizardProspectionView';
import { WizardSourcingView } from './WizardSourcingView';

import { WizardSupervisorView } from './WizardSupervisorView';
import { WizardExploitationView } from './WizardExploitationView';
import { WizardAchatsView } from './WizardAchatsView';

interface WizardRouterProps {
  templateId: string;
  onCancel: () => void;
  agentToEdit?: any;
  initialStep?: number;
}

export const WizardRouter: React.FC<WizardRouterProps> = ({ templateId, onCancel, agentToEdit, initialStep }) => {
  if (templateId === 'prospection') {
    return <WizardProspectionView templateId={templateId} onCancel={onCancel} agentToEdit={agentToEdit} initialStep={initialStep} />;
  }

  if (templateId === 'sourcing') {
    return <WizardSourcingView templateId={templateId} onCancel={onCancel} agentToEdit={agentToEdit} initialStep={initialStep} />;
  }

  if (templateId === 'supervisor') {
    return <WizardSupervisorView templateId={templateId} onCancel={onCancel} agentToEdit={agentToEdit} initialStep={initialStep} />;
  }

  if (templateId === 'exploitation') {
    return <WizardExploitationView templateId={templateId} onCancel={onCancel} agentToEdit={agentToEdit} initialStep={initialStep} />;
  }

  if (templateId === 'achats_supply') {
    return <WizardAchatsView templateId={templateId} onCancel={onCancel} agentToEdit={agentToEdit} initialStep={initialStep} />;
  }

  // Default to the original wizard for all other templates
  return <WizardView templateId={templateId} onCancel={onCancel} agentToEdit={agentToEdit} />;
};
