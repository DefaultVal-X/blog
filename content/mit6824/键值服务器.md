我来帮你打开这个页面并准确翻译其内容。
以下是对MIT 6.5840课程实验2（键值服务器）页面的准确中文翻译：

---

## 6.5840实验2：键值服务器

### 简介

在本实验中，你将构建一个单机键值服务器，确保每个Put操作在网络故障的情况下**最多执行一次**，并且操作是**线性化**的。你将使用这个KV服务器来实现一个锁。后续实验将复制这样的服务器以处理服务器崩溃的情况。

### KV服务器

每个客户端通过**Clerk**与键值服务器交互，Clerk向服务器发送RPC请求。客户端可以向服务器发送两种不同的RPC：`Put(key, value, version)`和`Get(key)`。服务器维护一个内存映射，记录每个键的（值，版本号）元组。键和值都是字符串。版本号记录该键被写入的次数。

`Put(key, value, version)`**仅当**Put的版本号与服务器的版本号匹配时，才会安装或替换映射中特定键的值。如果版本号匹配，服务器还会递增该键的版本号。如果版本号不匹配，服务器应返回`rpc.ErrVersion`。客户端可以通过调用版本号为0的`Put`来创建新键（服务器存储的结果版本号将是1）。如果Put的版本号大于0且键不存在，服务器应返回`rpc.ErrNoKey`。

`Get(key)`获取键的当前值及其关联的版本号。如果键在服务器上不存在，服务器应返回`rpc.ErrNoKey`。

为每个键维护版本号将有助于使用`Put`实现锁，并确保在网络不可靠且客户端重传时Put操作的**最多一次**语义。

完成本实验并通过所有测试后，你将从客户端调用`Clerk.Get`和`Clerk.Put`的角度拥有一个**线性化**的键值服务。也就是说，如果客户端操作不是并发的，每个客户端`Clerk.Get`和`Clerk.Put`将观察到由前面操作序列隐含的状态修改。对于并发操作，返回值和最终状态将等同于操作以某种顺序一次执行。如果操作在时间上有重叠，则它们是并发的：例如，如果客户端X调用`Clerk.Put()`，客户端Y调用`Clerk.Put()`，然后客户端X的调用返回。一个操作必须观察到在它开始之前已完成的所有操作的效果。有关更多背景信息，请参阅[线性化](https://pdos.csail.mit.edu/6.824/papers/linearizability-faq.txt)的FAQ。

线性化对应用程序很方便，因为它与从一次处理一个请求的单个服务器看到的行为相同。例如，如果一个客户端对更新请求从服务器获得成功的响应，其他客户端随后启动的读取将保证看到该更新的效果。为单个服务器提供线性化相对容易。

### 入门

我们在`src/kvsrv1`中为你提供了骨架代码和测试。`kvsrv1/client.go`实现了客户端用于管理与服务器RPC交互的Clerk；Clerk提供`Put`和`Get`方法。`kvsrv1/server.go`包含服务器代码，包括实现RPC请求服务器端的`Put`和`Get`处理程序。你需要修改`client.go`和`server.go`。RPC请求、回复和错误值在`kvsrv1/rpc`包的文件`kvsrv1/rpc/rpc.go`中定义，你应该查看该文件，但不需要修改`rpc.go`。

要启动并运行，请执行以下命令。不要忘记`git pull`以获取最新软件。

```bash
$ cd ~/6.5840
$ git pull
...
$ cd src/kvsrv1
$ go test -v
=== RUN   TestReliablePut
One client and reliable Put (reliable network)...
    kvsrv_test.go:25: Put err ErrNoKey
...
$
```

### 具有可靠网络的键值服务器

你的第一个任务是实现一个在**没有消息丢失**情况下工作的解决方案。你需要在`client.go`中的Clerk Put/Get方法中添加RPC发送代码，并在`server.go`中实现`Put`和`Get` RPC处理程序。

当你在测试套件中通过**可靠测试**时，你就完成了这个任务：

```bash
$ go test -v -run Reliable
=== RUN   TestReliablePut
One client and reliable Put (reliable network)...
  ... Passed --   0.0  1     5    0
--- PASS: TestReliablePut (0.00s)
=== RUN   TestPutConcurrentReliable
Test: many clients racing to put values to the same key (reliable network)...
info: linearizability check timed out, assuming history is ok
  ... Passed --   3.1  1 90171 90171
--- PASS: TestPutConcurrentReliable (3.07s)
=== RUN   TestMemPutManyClientsReliable
Test: memory use many put clients (reliable network)...
  ... Passed --   9.2  1 100000    0
--- PASS: TestMemPutManyClientsReliable (16.59s)
PASS
ok  \t6.5840/kvsrv1\t19.681s
```

每个`Passed`后的数字分别是**实际时间（秒）**、**常数1**、**发送的RPC数量（包括客户端RPC）**和**执行的键值操作数量（`Clerk` `Get`和`Put`调用）**。

- 使用`go test -race`检查你的代码是否无竞态条件。

### 使用键值Clerk实现锁

在许多分布式应用程序中，运行在不同机器上的客户端使用键值服务器来协调他们的活动。例如，ZooKeeper和Etcd允许客户端使用分布式锁进行协调，类似于Go程序中的线程可以使用锁（即`sync.Mutex`）进行协调。Zookeeper和Etcd通过**条件Put**实现这样的锁。

在本练习中，你的任务是实现一个基于客户端`Clerk.Put`和`Clerk.Get`调用的锁。该锁支持两种方法：`Acquire`和`Release`。锁的规范是**一次只有一个客户端能成功获取锁**；其他客户端必须等待第一个客户端使用`Release`释放锁。

我们在`src/kvsrv1/lock/`中为你提供了骨架代码和测试。你需要修改`src/kvsrv1/lock/lock.go`。你的`Acquire`和`Release`代码可以通过调用`lk.ck.Put()`和`lk.ck.Get()`与键值服务器通信。

如果客户端在持有锁时崩溃，锁将永远不会被释放。在比本实验更复杂的设计中，客户端会将[租约](https://en.wikipedia.org/wiki/Lease_(computer_science)#:~:text=Leases%20are%20commonly%20used%20in,to%20rely%20on%20the%20resource.)附加到锁上。当租约到期时，锁服务器将代表客户端释放锁。在本实验中，客户端不会崩溃，你可以忽略这个问题。

实现`Acquire`和`Release`。当你的代码通过锁子目录测试套件中的**可靠测试**时，你就完成了本练习：

```bash
$ cd lock
$ go test -v -run Reliable
=== RUN   TestOneClientReliable
Test: 1 lock clients (reliable network)...
  ... Passed --   2.0  1   974    0
--- PASS: TestOneClientReliable (2.01s)
=== RUN   TestManyClientsReliable
Test: 10 lock clients (reliable network)...
  ... Passed --   2.1  1 83194    0
--- PASS: TestManyClientsReliable (2.11s)
PASS
ok  \t6.5840/kvsrv1/lock\t4.120s
```

如果你还没有实现锁，第一个测试将成功。

本练习需要的代码很少，但需要比前一个练习更多的独立思考。

- 你需要为每个锁客户端一个**唯一标识符**；调用`kvtest.RandValue(8)`生成随机字符串。

- 锁服务应使用**特定键**来存储"锁状态"（你需要精确决定锁状态是什么）。要使用的键通过`src/kvsrv1/lock/lock.go`中`MakeLock`的参数`l`传递。

### 具有消息丢失的键值服务器

本练习的主要挑战是网络可能会**重新排序、延迟或丢弃**RPC请求和/或回复。为了从丢弃的请求/回复中恢复，Clerk必须**不断重试**每个RPC，直到收到服务器的回复。

如果网络丢弃了RPC请求消息，那么客户端重新发送请求将解决问题：服务器将接收并仅执行重新发送的请求。

然而，网络可能会丢弃RPC回复消息。客户端不知道哪个消息被丢弃；客户端只观察到它没有收到回复。如果是回复被丢弃，并且客户端重新发送RPC请求，那么服务器将收到该请求的两个副本。对于`Get`来说这是可以的，因为`Get`不修改服务器状态。使用相同版本号重新发送`Put` RPC是安全的，因为服务器**有条件地**根据版本号执行`Put`；如果服务器已接收并执行了`Put` RPC，它将对该RPC的重传副本响应`rpc.ErrVersion`而不是第二次执行Put。

一个棘手的情况是，如果服务器对Clerk重试的RPC响应`rpc.ErrVersion`。在这种情况下，Clerk无法知道Clerk的`Put`是否被服务器执行：第一个RPC可能已被服务器执行，但网络可能丢弃了来自服务器的成功响应，因此服务器仅对重传的RPC发送`rpc.ErrVersion`。或者，可能是另一个Clerk在Clerk的第一个RPC到达服务器之前更新了键，因此服务器没有执行Clerk的任何RPC，并对两者都回复`rpc.ErrVersion`。因此，如果Clerk对重传的Put RPC收到`rpc.ErrVersion`，`Clerk.Put`必须向应用程序返回`rpc.ErrMaybe`而不是`rpc.ErrVersion`，因为请求可能已被执行。然后由应用程序处理这种情况。如果服务器对**初始（非重传）**Put RPC响应`rpc.ErrVersion`，那么Clerk应向应用程序返回`rpc.ErrVersion`，因为RPC**肯定没有被**服务器执行。

如果Put操作是**精确一次**（即没有`rpc.ErrMaybe`错误）对应用程序开发人员会更方便，但如果没有为每个Clerk维护服务器状态，这很难保证。在本实验的最后一个练习中，你将使用Clerk实现一个锁来探索如何使用**最多一次**`Clerk.Put`进行编程。

现在你应该修改`kvsrv1/client.go`以在**丢弃的RPC请求和回复**情况下继续。客户端的`ck.clnt.Call()`返回**true**表示客户端收到了来自服务器的RPC回复；返回**false**表示没有收到回复（更准确地说，`Call()`等待回复消息的超时时间间隔，如果在这段时间内没有回复到达，则返回false）。你的`Clerk`应**继续重新发送RPC**，直到收到回复。记住上面关于`rpc.ErrMaybe`的讨论。你的解决方案**不需要**对服务器进行任何更改。

向`Clerk`添加代码以在未收到回复时重试。如果你的代码通过`kvsrv1/`中的所有测试，就像这样，你就完成了本任务：

```bash
$ go test -v
=== RUN   TestReliablePut
One client and reliable Put (reliable network)...
  ... Passed --   0.0  1     5    0
--- PASS: TestReliablePut (0.00s)
=== RUN   TestPutConcurrentReliable
Test: many clients racing to put values to the same key (reliable network)...
info: linearizability check timed out, assuming history is ok
  ... Passed --   3.1  1 106647 106647
--- PASS: TestPutConcurrentReliable (3.09s)
=== RUN   TestMemPutManyClientsReliable
Test: memory use many put clients (reliable network)...
  ... Passed --   8.0  1 100000    0
--- PASS: TestMemPutManyClientsReliable (14.61s)
=== RUN   TestUnreliableNet
One client (unreliable network)...
  ... Passed --   7.6  1   251  208
--- PASS: TestUnreliableNet (7.60s)
PASS
ok  \t6.5840/kvsrv1\t25.319s
```

- 在客户端重试之前，应该等待一点时间；你可以使用go的`time`包并调用`time.Sleep(100 * time.Millisecond)`

### 使用键值Clerk和不可靠网络实现锁

修改你的锁实现，以在**网络不可靠**时与你的修改后的键值客户端**正确工作**。当你的代码通过**所有**`kvsrv1/lock/`测试，包括不可靠的测试时，你就完成了本练习：

```bash
$ cd lock
$ go test -v
=== RUN   TestOneClientReliable
Test: 1 lock clients (reliable network)...
  ... Passed --   2.0  1   968    0
--- PASS: TestOneClientReliable (2.01s)
=== RUN   TestManyClientsReliable
Test: 10 lock clients (reliable network)...
  ... Passed --   2.1  1 10789    0
--- PASS: TestManyClientsReliable (2.12s)
=== RUN   TestOneClientUnreliable
Test: 1 lock clients (unreliable network)...
  ... Passed --   2.3  1    70    0
--- PASS: TestOneClientUnreliable (2.27s)
=== RUN   TestManyClientsUnreliable
Test: 10 lock clients (unreliable network)...
  ... Passed --   3.6  1   908    0
--- PASS: TestManyClientsUnreliable (3.62s)
PASS
ok  \t6.5840/kvsrv1/lock\t10.033s
```

---

这个翻译保持了原文的技术准确性和完整性，包括所有的代码示例、命令和测试输出。专业术语如"linearizable"、"at-most-once"等都按照分布式系统领域的标准译法进行了翻译。