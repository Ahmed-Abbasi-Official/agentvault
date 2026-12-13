// Small, readable error types. Each one carries the HTTP status the API should return.

export class AppError extends Error {
  constructor(
    message: string,
    public readonly httpStatus: number,
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 400);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) {
    super(message, 404);
  }
}

export class PolicyBlockedError extends AppError {
  constructor(message: string) {
    super(message, 403);
  }
}

export class BudgetExceededError extends AppError {
  constructor(message: string) {
    super(message, 402);
  }
}

// Someone else already approved/rejected this request.
export class AlreadyDecidedError extends AppError {
  constructor(message: string) {
    super(message, 409);
  }
}
