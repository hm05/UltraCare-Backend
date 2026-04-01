/// <reference types="jest" />
export const mockSupabaseQuery = {
    insert: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    neq: jest.fn().mockReturnThis(),
    in: jest.fn().mockReturnThis(),
    contains: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    ilike: jest.fn().mockReturnThis(),
    or: jest.fn().mockReturnThis(),
    gte: jest.fn().mockReturnThis(),
    lte: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue({ data: { id: 1 }, error: null }),
};

export const mockSupabaseClient = {
    from: jest.fn(() => mockSupabaseQuery),
    auth: {
        signUp: jest.fn(),
        signInWithPassword: jest.fn(),
        resetPasswordForEmail: jest.fn(),
        admin: {
            generateLink: jest.fn(),
            deleteUser: jest.fn(),
            updateUserById: jest.fn(),
            signOut: jest.fn(),
        }
    },
    storage: {
        from: jest.fn().mockReturnValue({
            upload: jest.fn(),
            getPublicUrl: jest.fn(),
            createSignedUrl: jest.fn(),
        })
    }
};

export const createClient = jest.fn(() => mockSupabaseClient);
