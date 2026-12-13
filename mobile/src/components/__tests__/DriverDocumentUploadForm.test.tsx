import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { DriverDocumentUploadForm } from '../DriverDocumentUploadForm';
jest.mock('@react-native-community/datetimepicker', () => 'DatePicker');
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: 'Icon' }));
it('collects all details before submitting and preserves them on validation failure', async () => {
  const submit = jest.fn().mockResolvedValue(undefined);
  render(<DriverDocumentUploadForm fileName="license.pdf" documentType="DRIVER_LICENSE" uploading={false} onCancel={jest.fn()} onSubmit={submit} />);
  fireEvent.press(screen.getByRole('button', { name: 'Submit for review' }));
  expect(submit).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Document number')).toHaveProp('accessibilityHint', 'Enter the document number.');
  fireEvent.changeText(screen.getByLabelText('Document number'), 'DL-123');
  fireEvent.changeText(screen.getByLabelText('Issuing authority'), 'State DMV');
  fireEvent.changeText(screen.getByLabelText('Issue date'), '2026-11-08');
  fireEvent.changeText(screen.getByLabelText('Expiry date'), '2025-11-08');
  fireEvent.press(screen.getByRole('button', { name: 'Submit for review' }));
  expect(screen.getByText('Expiry date cannot be earlier than issue date.')).toBeTruthy();
  expect(submit).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('Expiry date'), '2027-11-08');
  fireEvent.press(screen.getByRole('button', { name: 'Submit for review' }));
  await waitFor(() => expect(submit).toHaveBeenCalledWith({ documentNumber: 'DL-123', issuingAuthority: 'State DMV', issueDate: '2026-11-08', expiryDate: '2027-11-08' }));
});

it('prevents repeated uploads and preserves metadata after a rejected submission', async () => {
  let reject!: (cause: Error) => void;
  const submit = jest.fn(() => new Promise<void>((_resolve, no) => { reject = no; }));
  render(<DriverDocumentUploadForm fileName="license.pdf" documentType="DRIVER_LICENSE" uploading={false} onCancel={jest.fn()} onSubmit={submit} />);
  for (const [label, value] of [['Document number', 'DL-1'], ['Issuing authority', 'Test office'], ['Issue date', '2026-12-01'], ['Expiry date', '2027-12-01']]) fireEvent.changeText(screen.getByLabelText(label), value);
  fireEvent.press(screen.getByRole('button', { name: 'Submit for review' }));
  fireEvent.press(screen.getByRole('button', { name: 'Submit for review' }));
  expect(submit).toHaveBeenCalledTimes(1);
  reject(new Error('Private SDK details'));
  await screen.findByText('Document not submitted. Try again.');
  expect(screen.getByLabelText('Document number')).toHaveProp('value', 'DL-1');
  expect(screen.queryByText('Private SDK details')).toBeNull();
});
