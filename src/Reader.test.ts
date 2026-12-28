import { SignalController } from "@pawel-kuznik/iventy";
import { Reader } from "./Reader";
import { ReaderStream } from "./ReaderStream";
import { read } from "fs";
import exp from "constants";

describe('Reader', () => {

    it('should load data', async () => {

        const reader = new Reader(() => Promise.resolve(42));
        await reader.start();
        const result = reader.read();

        expect(result).toEqual(42);
    });
    it('should throw when the data is not yet there', done => {

        try {
            const reader = new Reader(() => Promise.resolve(42));
            reader.start();
            reader.read();
        }

        catch(reason: any) {

            expect('then' in reason).toBeTruthy();
            done();
        }
    });
    it('should throw when read without starting (cause it needs to ask for load)', done => {

        try {
            const reader = new Reader(() => Promise.resolve(42));
            reader.read();
        }

        catch(reason: any) {

            expect('then' in reason).toBeTruthy();
            done();
        }
    });
    it('should honor the parameter', async () => {

        const reader = new Reader<number, number>((param: number) => Promise.resolve(param));
        const startResult = await reader.start(42);
        expect(startResult).toEqual(42);
        expect(reader.result).toEqual(42);
        expect(reader.read(42)).toEqual(42);
    });
    it('should assign error when promise rejects', async () => {

        const error = Error("good");
        const reader = new Reader<void>(() => Promise.reject(error));
        await reader.start();
        expect(reader.error).toEqual(error);
    });
    it('should not reload when the parameter does not change', async () => {

        const reader = new Reader<number, number>((param: number) => Promise.resolve(param));
        await reader.start(42);
        expect(() => reader.read(42)).not.toThrow();
    });
    it('should reload when the parameter changes', async () => {

        const reader = new Reader<number, number>((param: number) => Promise.resolve(param));
        await reader.start(42);
        expect(() => reader.read(16)).toThrow();
    });
    it('should trigger start when starts loading data', done => {

        const reader = new Reader<number>(() => Promise.resolve(42));
        reader.handle('start', () => done());

        reader.start();
    });
    it('should trigger done when it is ready to deliver data', done => {

        const reader = new Reader<number>(() => Promise.resolve(42));
        reader.handle('done', () => done());

        reader.start();
    });
    it('should trigger error when it is getting an error', async () => {

        const reader = new Reader<number>(() => Promise.reject(Error('expected')));
        const fn = jest.fn();
        reader.handle('error', () => fn());

        try {
            await reader.start();
        }

        catch(error: any) {
            expect(fn).toBeCalled();
        }
    });
    it('should trigger reset when it is forced to reset', done => {

        const reader = new Reader<number>(() => Promise.reject(Error('expected')));
        reader.handle('reset', () => done());

        reader.reset();
    });
    it('should reload when reload signal demands it', done => {

        const controller = new SignalController<number>();

        const reader = new Reader<number, number>((param: number) => Promise.resolve(param), { reloadSignal: controller.signal });
        reader.start(42);

        controller.activate(16);

        reader.on('done', event => {

            if (reader.result == 16) done(); 
        });
    });
    it('should ignore a late result of a read that was aborted by a parameter change', async () => {

        const resolvers: Record<number, (value: number) => void> = { };
        const reader = new Reader<number, number>((param: number) => new Promise(resolve => {
            resolvers[param] = resolve;
        }));

        const done = jest.fn();
        reader.on('done', done);

        const first = reader.start(1);
        const second = reader.start(2);

        resolvers[2](2);
        expect(await second).toEqual(2);

        resolvers[1](1);
        expect(await first).toBeUndefined();

        expect(reader.result).toEqual(2);
        expect(done).toHaveBeenCalledTimes(1);
    });
    it('should ignore a late error of a read that was reset', async () => {

        let rejectFetch: (reason: any) => void = () => { };
        const reader = new Reader<number>(() => new Promise((_, reject) => {
            rejectFetch = reject;
        }));

        const error = jest.fn();
        reader.on('error', error);

        const started = reader.start();
        reader.reset();

        rejectFetch(Error('late'));
        expect(await started).toBeUndefined();

        expect(reader.error).toBeUndefined();
        expect(error).not.toHaveBeenCalled();
    });
    it('should call done event when event stream updated', done => {

        class TestStream extends ReaderStream<number, number> {

            fetch(params: number): Promise<number> {
                return Promise.resolve(params);
            }
        }

        const stream = new TestStream();
        const reader = new Reader<number, number>(stream);

        reader.on('done', () => {

            expect(reader.result).toEqual(35);
            if (reader.result === 35) done();
        });

        stream.update(35, 35);
    });
});