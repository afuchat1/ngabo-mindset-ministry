import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SavingsGoal } from '@/lib/finance';
import { FinanceSavingsGoal } from '@/components/member-platform/finance/finance-savings-goal';

const goal: SavingsGoal = {
  id: true,
  title: 'New ministry van',
  target_amount: 5000000,
  saved_amount: 1500000,
  target_date: null,
  updated_by: null,
  created_at: '',
  updated_at: '',
};

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('savings goal card', () => {
  it('shows how far the goal has come and adds money from the card', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<FinanceSavingsGoal goal={goal} onSave={onSave} />);

    expect(screen.getByRole('heading', { name: 'New ministry van' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '30');

    fireEvent.change(screen.getByLabelText('Amount to add to savings'), { target: { value: '500000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        title: 'New ministry van',
        target_amount: 5000000,
        saved_amount: 2000000,
        target_date: null,
      }),
    );
  });

  it('sets a goal when none exists yet', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<FinanceSavingsGoal goal={null} onSave={onSave} />);

    expect(screen.getByRole('heading', { name: 'No savings goal yet' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Set a goal/ }));

    fireEvent.change(await screen.findByLabelText('What are you saving for?'), { target: { value: 'Roof repairs' } });
    fireEvent.change(screen.getByLabelText('Target (UGX)'), { target: { value: '3000000' } });
    fireEvent.change(screen.getByLabelText('Saved so far (UGX)'), { target: { value: '250000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save goal' }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        title: 'Roof repairs',
        target_amount: 3000000,
        saved_amount: 250000,
        target_date: null,
      }),
    );
  });
});
